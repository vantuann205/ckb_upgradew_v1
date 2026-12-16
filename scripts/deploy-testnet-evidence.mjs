import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { ccc } from '@ckb-ccc/ccc'
import { analyzeScript } from '../src/server/ckb-inspector.ts'
import { diffSnapshots, extractSnapshot, normalizeSaved } from '../src/watch-v2.ts'

const PRIVATE_KEY = process.env.CKB_TESTNET_PRIVATE_KEY?.trim()
if (!PRIVATE_KEY || !/^0x[\da-fA-F]{64}$/.test(PRIVATE_KEY)) {
  console.error('Set CKB_TESTNET_PRIVATE_KEY (0x + 64 hex chars) in environment before running.')
  process.exit(1)
}

const TESTNET_RPCS = [
  process.env.CKB_TESTNET_RPC_URL,
  'https://testnet.ckbapp.dev/',
  'https://testnet.ckb.dev/',
].filter(Boolean)

const TYPE_ID_CODE_HASH = '0x00000000000000000000000000000000000000000000000000545950455f4944'
const SECP256K1_CODE_HASH = '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8'
const CODE_CELL_CAPACITY = 2_500n * 100_000_000n // 2,500 CKB

const EVIDENCE_DIR = path.resolve('evidence/testnet-pudge')
const v1Bytes = fs.readFileSync(path.join(EVIDENCE_DIR, 'artifacts/cell-policy-v1.bc'))
const v2Bytes = fs.readFileSync(path.join(EVIDENCE_DIR, 'artifacts/cell-policy-v2.bc'))
const v1Hex = ccc.hexFrom(v1Bytes)
const v2Hex = ccc.hexFrom(v2Bytes)
const v1DataHash = ccc.hashCkb(v1Bytes).toLowerCase()
const v2DataHash = ccc.hashCkb(v2Bytes).toLowerCase()
assert.notEqual(v1DataHash, v2DataHash, 'v1 and v2 binaries must have distinct data hashes')

const client = new ccc.ClientPublicTestnet({ url: TESTNET_RPCS[0] })
const signer = new ccc.SignerCkbPrivateKey(client, PRIVATE_KEY)
const deployerAddrObj = await signer.getRecommendedAddressObj()
const deployerAddress = deployerAddrObj.toString()
const deployerLock = deployerAddrObj.script

const burnLock = ccc.Script.from({
  codeHash: SECP256K1_CODE_HASH,
  hashType: 'type',
  args: `0x${'00'.repeat(20)}`,
})

async function rpcPost(method, params) {
  let lastErr
  for (const url of TESTNET_RPCS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
        signal: AbortSignal.timeout(8_000),
      })
      const json = await res.json()
      if (json.error) throw new Error(json.error.message || JSON.stringify(json.error))
      return json.result
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr
}

async function waitCommitted(txHash) {
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline) {
    const res = await rpcPost('get_transaction', [txHash]).catch(() => null)
    if (res?.tx_status?.status === 'committed') {
      return {
        block_number: res.tx_status.block_number,
        block_hash: res.tx_status.block_hash,
      }
    }
    await new Promise((r) => setTimeout(r, 3_000))
  }
  throw new Error(`Timed out waiting for committed tx ${txHash}`)
}

async function waitIndexedLiveCell(typeIdScript, expectedTxHash) {
  const deadline = Date.now() + 120_000
  while (Date.now() < deadline) {
    const cells = await rpcPost('get_cells', [
      {
        script: {
          code_hash: typeIdScript.codeHash,
          hash_type: typeIdScript.hashType,
          args: typeIdScript.args,
        },
        script_type: 'type',
        script_search_mode: 'exact',
        with_data: false,
      },
      'desc',
      '0x5',
    ]).catch(() => null)
    const match = cells?.objects?.find((c) => c.out_point?.tx_hash?.toLowerCase() === expectedTxHash.toLowerCase())
    if (match) return match
    await new Promise((r) => setTimeout(r, 2_500))
  }
  throw new Error(`Timed out waiting for indexer to reflect cell ${expectedTxHash}`)
}

async function sendAndConfirm(tx, label, typeIdScript) {
  const txHash = (await signer.sendTransaction(tx)).toLowerCase()
  console.log(`[${label}] broadcast tx_hash=${txHash}`)
  const status = await waitCommitted(txHash)
  console.log(`[${label}] committed at block=${status.block_number}`)
  await waitIndexedLiveCell(typeIdScript, txHash)
  console.log(`[${label}] indexed live cell confirmed`)
  return { txHash, ...status }
}

async function deployTypeIdV1(label) {
  const tx = ccc.Transaction.from({
    outputs: [
      {
        capacity: CODE_CELL_CAPACITY,
        lock: deployerLock,
        type: {
          codeHash: TYPE_ID_CODE_HASH,
          hashType: 'type',
          args: `0x${'00'.repeat(32)}`,
        },
      },
    ],
    outputsData: [v1Hex],
  })
  await tx.completeInputsByCapacity(signer)
  const typeIdArgs = ccc.hashTypeId(tx.inputs[0], 0)
  const typeIdScript = ccc.Script.from({
    codeHash: TYPE_ID_CODE_HASH,
    hashType: 'type',
    args: typeIdArgs,
  })
  tx.outputs[0].type = typeIdScript
  await tx.completeFeeBy(signer, 1500)
  assert.equal(
    ccc.hashTypeId(tx.inputs[0], 0).toLowerCase(),
    typeIdArgs.toLowerCase(),
    'Input[0] must stay invariant after fee completion for Type ID consensus validity',
  )
  const confirmed = await sendAndConfirm(tx, label, typeIdScript)
  const consumerScript = {
    code_hash: typeIdScript.hash().toLowerCase(),
    hash_type: 'type',
    args: '0x',
  }
  return { confirmed, typeIdScript, consumerScript }
}

async function replaceCodeCell(label, prevTxHash, typeIdScript, nextLock, nextDataHex) {
  const tx = ccc.Transaction.from({
    inputs: [
      {
        previousOutput: { txHash: prevTxHash, index: 0 },
        since: 0n,
      },
    ],
    outputs: [
      {
        capacity: CODE_CELL_CAPACITY,
        lock: nextLock,
        type: typeIdScript,
      },
    ],
    outputsData: [nextDataHex],
  })
  await tx.completeFeeBy(signer, 1500)
  return sendAndConfirm(tx, label, typeIdScript)
}

console.log(`Deployer Testnet address: ${deployerAddress}`)
const startBal = await client.getBalance([deployerLock])
console.log(`Initial Pudge balance: ${(Number(startBal) / 1e8).toFixed(4)} CKB`)
console.log(`v1 bytecode: ${v1Bytes.length} B (${v1DataHash})`)
console.log(`v2 bytecode: ${v2Bytes.length} B (${v2DataHash})`)

// Contract 1: Deploy v1 -> Upgrade data_hash v2 -> Burn Lock v3
const c1Deploy = await deployTypeIdV1('C1-deploy-v1')
const c1ReportV1 = await analyzeScript({ network: 'testnet', script: c1Deploy.consumerScript })
const snapC1V1 = extractSnapshot(c1ReportV1)
assert.ok(snapC1V1)
assert.equal(snapC1V1.data_hash, v1DataHash)
assert.equal(c1ReportV1.code_cell?.lock_details?.authority_mode, 'single-sig')

await new Promise((r) => setTimeout(r, 10_000))

const c1Upgrade = await replaceCodeCell('C1-upgrade-v2', c1Deploy.confirmed.txHash, c1Deploy.typeIdScript, deployerLock, v2Hex)
const c1ReportV2 = await analyzeScript({ network: 'testnet', script: c1Deploy.consumerScript })
const snapC1V2 = extractSnapshot(c1ReportV2)
assert.ok(snapC1V2)
assert.equal(snapC1V2.data_hash, v2DataHash)
assert.equal(diffSnapshots(snapC1V1, snapC1V2).kind, 'code-upgraded')

await new Promise((r) => setTimeout(r, 10_000))

const c1Burn = await replaceCodeCell('C1-burn-lock-v3', c1Upgrade.txHash, c1Deploy.typeIdScript, burnLock, v2Hex)
const c1ReportV3 = await analyzeScript({ network: 'testnet', script: c1Deploy.consumerScript })
const snapC1V3 = extractSnapshot(c1ReportV3)
assert.ok(snapC1V3)
assert.equal(c1ReportV3.code_cell?.lock_details?.authority_mode, 'frozen')
assert.equal(c1ReportV3.history?.versions?.length, 3)
assert.equal(diffSnapshots(snapC1V2, snapC1V3).kind, 'authority-changed')

await new Promise((r) => setTimeout(r, 10_000))

// Contract 2: Deploy v1 -> Upgrade data_hash v2 (active upgradeable, kept under single-sig lock)
const c2Deploy = await deployTypeIdV1('C2-deploy-v1')
const c2ReportV1 = await analyzeScript({ network: 'testnet', script: c2Deploy.consumerScript })
const snapC2V1 = extractSnapshot(c2ReportV1)
assert.ok(snapC2V1)
assert.equal(snapC2V1.data_hash, v1DataHash)

await new Promise((r) => setTimeout(r, 10_000))

const c2Upgrade = await replaceCodeCell('C2-upgrade-v2', c2Deploy.confirmed.txHash, c2Deploy.typeIdScript, deployerLock, v2Hex)
const c2ReportV2 = await analyzeScript({ network: 'testnet', script: c2Deploy.consumerScript })
const snapC2V2 = extractSnapshot(c2ReportV2)
assert.ok(snapC2V2)
assert.equal(c2ReportV2.history?.versions?.length, 2)
assert.equal(c2ReportV2.code_cell?.lock_details?.authority_mode, 'single-sig')
assert.equal(diffSnapshots(snapC2V1, snapC2V2).kind, 'code-upgraded')

const endBal = await client.getBalance([deployerLock])
console.log(`Final Pudge balance: ${(Number(endBal) / 1e8).toFixed(4)} CKB`)

const explorerTx = (h) => `https://pudge.explorer.nervos.org/transaction/${h}`

const manifest = {
  network: 'testnet',
  generated_at: new Date().toISOString(),
  deployer_address: deployerAddress,
  burn_address_label: 'Secp256k1 all-zero args burn lock (unspendable)',
  burn_lock: {
    code_hash: burnLock.codeHash.toLowerCase(),
    hash_type: burnLock.hashType,
    args: burnLock.args.toLowerCase(),
  },
  binaries: {
    v1: {
      file: 'evidence/testnet-pudge/artifacts/cell-policy-v1.bc',
      bytes: v1Bytes.length,
      data_hash: v1DataHash,
    },
    v2: {
      file: 'evidence/testnet-pudge/artifacts/cell-policy-v2.bc',
      bytes: v2Bytes.length,
      data_hash: v2DataHash,
    },
  },
  frozen_lifecycle: {
    description: 'Deploy Type ID v1 -> upgrade bytecode data_hash to v2 -> burn code cell lock to zero-args lock (3 on-chain versions)',
    consumer_script: c1Deploy.consumerScript,
    type_id_script: {
      code_hash: c1Deploy.typeIdScript.codeHash.toLowerCase(),
      hash_type: c1Deploy.typeIdScript.hashType,
      args: c1Deploy.typeIdScript.args.toLowerCase(),
    },
    transactions: [
      { step: 1, action: 'deploy_v1', tx_hash: c1Deploy.confirmed.txHash, out_point: `${c1Deploy.confirmed.txHash}:0`, block_number: c1Deploy.confirmed.block_number, data_hash: v1DataHash, lock_mode: 'single-sig', explorer: explorerTx(c1Deploy.confirmed.txHash) },
      { step: 2, action: 'upgrade_v2', tx_hash: c1Upgrade.txHash, out_point: `${c1Upgrade.txHash}:0`, block_number: c1Upgrade.block_number, data_hash: v2DataHash, lock_mode: 'single-sig', explorer: explorerTx(c1Upgrade.txHash) },
      { step: 3, action: 'burn_lock_v3', tx_hash: c1Burn.txHash, out_point: `${c1Burn.txHash}:0`, block_number: c1Burn.block_number, data_hash: v2DataHash, lock_mode: 'frozen', explorer: explorerTx(c1Burn.txHash) },
    ],
    final_authority_mode: c1ReportV3.code_cell?.lock_details?.authority_mode,
    final_version_count: c1ReportV3.history?.versions?.length,
  },
  active_upgrade_lifecycle: {
    description: 'Deploy Type ID v1 -> upgrade bytecode data_hash to v2 under single-sig lock (2 on-chain versions)',
    consumer_script: c2Deploy.consumerScript,
    type_id_script: {
      code_hash: c2Deploy.typeIdScript.codeHash.toLowerCase(),
      hash_type: c2Deploy.typeIdScript.hashType,
      args: c2Deploy.typeIdScript.args.toLowerCase(),
    },
    transactions: [
      { step: 1, action: 'deploy_v1', tx_hash: c2Deploy.confirmed.txHash, out_point: `${c2Deploy.confirmed.txHash}:0`, block_number: c2Deploy.confirmed.block_number, data_hash: v1DataHash, lock_mode: 'single-sig', explorer: explorerTx(c2Deploy.confirmed.txHash) },
      { step: 2, action: 'upgrade_v2', tx_hash: c2Upgrade.txHash, out_point: `${c2Upgrade.txHash}:0`, block_number: c2Upgrade.block_number, data_hash: v2DataHash, lock_mode: 'single-sig', explorer: explorerTx(c2Upgrade.txHash) },
    ],
    final_authority_mode: c2ReportV2.code_cell?.lock_details?.authority_mode,
    final_version_count: c2ReportV2.history?.versions?.length,
  },
}

const watchlistBaseline = normalizeSaved([
  {
    script: c2Deploy.consumerScript,
    network: 'testnet',
    tag: 'upgradeable-evidence',
    note: 'Pinned at v1 (expected live diff: Code upgraded!)',
    snapshot: snapC2V1,
  },
  {
    script: c1Deploy.consumerScript,
    network: 'testnet',
    tag: 'review',
    note: 'Pinned at v2 pre-burn (expected live diff: Authority changed! to frozen burn lock)',
    snapshot: snapC1V2,
  },
])

fs.writeFileSync(path.join(EVIDENCE_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
fs.writeFileSync(path.join(EVIDENCE_DIR, 'watchlist-baseline.json'), JSON.stringify(watchlistBaseline, null, 2) + '\n')
console.log('Recorded manifest.json and watchlist-baseline.json successfully.')
