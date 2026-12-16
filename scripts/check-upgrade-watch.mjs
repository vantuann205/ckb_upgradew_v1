import fs from 'node:fs'
import assert from 'node:assert/strict'
import { ccc } from '@ckb-ccc/ccc'
import {
  analyzeScript,
  InspectError,
  inspectTransaction,
  parseScript,
  providerHealth,
  resetPreferredEndpoints,
  scanAddress,
} from '../src/server/ckb-inspector.ts'
import { checkCkbScript as checkBrowserScript, sampleImmutableScript, sampleTypeScript } from '../src/upgrade-watch.ts'
import { mergeSaved, normalizeSaved, parseShare, shareUrl, extractSnapshot, diffSnapshots } from '../src/watch-v2.ts'
import {
  detectInspectInput,
  evaluateAddressGuard,
  evaluateScriptGuard,
  evaluateTransactionGuard,
  GUARD_DEMO_SCENARIOS,
} from '../src/shared/pre-sign-guard.ts'
import { buildMarkdownReport } from '../src/shared/report-markdown.ts'
import { cachedLookup, guardRequest } from '../src/server/request-guard.ts'
import { unpackDepGroupOutPoints } from '../src/server/dep-group.ts'
import { describeVmReference } from '../src/shared/vm-semantics.ts'
import { lookupKnownScript } from '../src/shared/known-scripts.ts'
import { matchPublishedBinary } from '../src/shared/binary-catalog.ts'
import { decodeSinceHex } from '../src/shared/since-timelock.ts'
import { decodeMultisigFromWitness } from '../src/shared/multisig-witness.ts'
import { assessCodeCellLock } from '../src/shared/lock-authority.ts'

const type = checkBrowserScript(sampleTypeScript)
assert.equal(type.typeHashReference, true)
assert.equal(type.script.hash_type, 'type')
assert.match(type.summary, /lock authorizes spending.*Type Script also constrains replacement outputs/)

const immutable = checkBrowserScript(sampleImmutableScript)
assert.equal(immutable.typeHashReference, false)
assert.equal(immutable.script.hash_type, 'data1')
assert.match(immutable.summary, /does not follow a replacement code cell/)

for (const hashType of ['data', 'data2']) {
  const check = checkBrowserScript(JSON.stringify({
    code_hash: `0x${'3'.repeat(64)}`,
    hash_type: hashType,
    args: '0x',
  }))
  assert.equal(check.typeHashReference, false)
  assert.equal(check.script.hash_type, hashType)
}

for (const invalid of [
  'not json',
  '[]',
  JSON.stringify({ code_hash: '0x1234', hash_type: 'type', args: '0x' }),
  JSON.stringify({ code_hash: `0x${'a'.repeat(64)}`, hash_type: 'data3', args: '0x' }),
  JSON.stringify({ code_hash: `0x${'a'.repeat(64)}`, hash_type: 'type', args: '0x1' }),
]) {
  assert.throws(() => checkBrowserScript(invalid))
}

assert.throws(() => parseScript({ code_hash: '0x1234', hash_type: 'type', args: '0x' }), InspectError)

const saved = normalizeSaved([{ script: JSON.parse(sampleTypeScript), network: 'mainnet', tag: 'review', note: 'Check later' }])
assert.equal(saved.length, 1)
assert.equal(saved[0].note, 'Check later')
assert.equal(mergeSaved(saved, saved).length, 1)
assert.throws(() => normalizeSaved([{ script: JSON.parse(sampleTypeScript), network: 'invalid' }]))
assert.throws(() => normalizeSaved([{ script: { code_hash: 'oops' }, network: 'mainnet' }]))
const link = shareUrl(saved[0].script, 'mainnet', 'https://example.test/')
assert.deepEqual(parseShare(link), { script: saved[0].script, network: 'mainnet' })
assert.equal(parseShare('https://example.test/'), null)
assert.throws(() => parseShare('https://example.test/?network=mainnet&script=!!!'))
let cacheCalls = 0
assert.equal(await cachedLookup('test-key', async () => ++cacheCalls), 1)
assert.equal(await cachedLookup('test-key', async () => ++cacheCalls), 1)
for (let i = 0; i < 30; i++) guardRequest('test-ip', 1000)
assert.throws(() => guardRequest('test-ip', 1000), error => error instanceof InspectError && error.status === 429)

const secpLock = {
  code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
  hash_type: 'type',
  args: `0x${'a'.repeat(40)}`,
}
const typeCode = {
  code_hash: `0x${'b'.repeat(64)}`,
  hash_type: 'data1',
  args: '0x',
}
const typeHash = ccc.Script.from({ codeHash: typeCode.code_hash, hashType: typeCode.hash_type, args: typeCode.args }).hash().toLowerCase()
const txHash = `0x${'c'.repeat(64)}`
const codeCell = {
  out_point: { tx_hash: txHash, index: '0x0' },
  block_number: '0x100',
  output: { capacity: '0x2540be400', lock: secpLock, type: typeCode },
}
const tx = {
  hash: txHash,
  inputs: [],
  outputs: [codeCell.output],
  outputs_data: ['0x1234'],
}
const calls = []
const fakeFetch = async (_url, init) => {
  const request = JSON.parse(init.body)
  calls.push(request.method)
  let result
  if (request.method === 'get_cells') result = { objects: [codeCell], last_cursor: '' }
  else if (request.method === 'get_indexer_tip') result = { block_number: '0x100', block_hash: txHash }
  else if (request.method === 'get_transaction') result = { transaction: tx, tx_status: { status: 'committed', block_number: '0x100' } }
  else throw new Error(`Unexpected RPC method ${request.method}`)
  return Response.json({ id: request.id, jsonrpc: '2.0', result })
}

const fixedReport = await analyzeScript({ script: JSON.parse(sampleImmutableScript), network: 'mainnet' }, async () => {
  throw new Error('Fixed hash analysis should not make an RPC request.')
})
assert.equal(fixedReport.reference, 'fixed')
assert.equal(fixedReport.history.complete, true)

const report = await analyzeScript({
  script: { code_hash: typeHash, hash_type: 'type', args: '0x' },
  network: 'mainnet',
}, fakeFetch)
assert.equal(report.reference, 'type')
assert.equal(report.code_cell.out_point.tx_hash, txHash)
assert.equal(report.code_cell.lock_assessment.startsWith('Recognized CKB single-signature lock'), true)
assert.equal(report.history.complete, true)
assert.equal(report.history.versions.length, 1)
assert.equal(report.search.complete, true)
assert.deepEqual(calls, ['get_cells', 'get_indexer_tip', 'get_transaction'])

const emptyReport = await analyzeScript({ script: { code_hash: typeHash, hash_type: 'type', args: '0x' }, network: 'mainnet' }, async (_url, init) => {
  const request = JSON.parse(init.body)
  return Response.json({ id: request.id, result: request.method === 'get_cells' ? { objects: [], last_cursor: '' } : { block_number: '0x100', block_hash: txHash } })
})
assert.equal(emptyReport.code_cell, null)
assert.equal(emptyReport.history.complete, false)
assert.match(emptyReport.summary, /No live Type ID code cell/)

const ambiguousReport = await analyzeScript({ script: { code_hash: typeHash, hash_type: 'type', args: '0x' }, network: 'mainnet' }, async (_url, init) => {
  const request = JSON.parse(init.body)
  return Response.json({ id: request.id, result: request.method === 'get_cells' ? { objects: [codeCell, codeCell], last_cursor: '' } : { block_number: '0x100', block_hash: txHash } })
})
assert.equal(ambiguousReport.code_cell, null)
assert.match(ambiguousReport.history.reason, /Multiple matching/)

let typeIdPages = 0
const cappedReport = await analyzeScript({ script: { code_hash: typeHash, hash_type: 'type', args: '0x' }, network: 'mainnet' }, async (_url, init) => {
  const request = JSON.parse(init.body)
  if (request.method === 'get_indexer_tip') return Response.json({ id: request.id, result: { block_number: '0x100', block_hash: txHash } })
  typeIdPages++
  return Response.json({ id: request.id, result: { objects: Array.from({ length: 100 }, () => ({ output: { type: { ...typeCode, code_hash: `0x${'d'.repeat(64)}` } } })), last_cursor: `0x${typeIdPages}` } })
})
assert.equal(typeIdPages, 20)
assert.equal(cappedReport.search.cells_checked, 2_000)
assert.equal(cappedReport.search.complete, false)
assert.match(cappedReport.summary, /not proof that no matching cell exists/)

await assert.rejects(
  analyzeScript({ script: { code_hash: typeHash, hash_type: 'type', args: '0x' }, network: 'mainnet' }, async () => Response.json({ error: { code: -1, message: 'unavailable' } })),
  (error) => error instanceof InspectError && error.status === 502,
)
await assert.rejects(
  analyzeScript({ script: { code_hash: typeHash, hash_type: 'type', args: '0x' }, network: 'mainnet' }, async () => { throw new Error('offline') }),
  (error) => error instanceof InspectError && error.status === 503,
)

const addressLock = ccc.Script.from({ codeHash: secpLock.code_hash, hashType: secpLock.hash_type, args: secpLock.args })
const address = new ccc.Address(addressLock, 'ckb').toString()
const scan = await scanAddress({ address, network: 'mainnet' }, async (_url, init) => {
  const request = JSON.parse(init.body)
  if (request.method === 'get_cells') return Response.json({ id: request.id, result: { objects: [{ output: { capacity: '0x174876e800', lock: secpLock, type: typeCode } }], last_cursor: '' } })
  if (request.method === 'get_cells_capacity') return Response.json({ id: request.id, result: { capacity: '0x174876e800', block_number: '0x100', block_hash: txHash } })
  throw new Error(`Unexpected address RPC ${request.method}`)
})
assert.equal(scan.returned_cell_count, 1)
assert.equal(scan.total_capacity_shannons, BigInt('0x174876e800').toString())
assert.equal(scan.scripts[0].cell_count, 1)
assert.equal(scan.block.number, '0x100')
assert.equal(scan.block.hash, txHash)

let addressPages = 0
const truncatedScan = await scanAddress({ address, network: 'mainnet' }, async (_url, init) => {
  const request = JSON.parse(init.body)
  if (request.method === 'get_cells_capacity') return Response.json({ id: request.id, result: { capacity: '0x0', block_number: '0x100', block_hash: txHash } })
  addressPages++
  return Response.json({ id: request.id, result: { objects: Array.from({ length: 100 }, () => ({ output: { capacity: '0x1', lock: secpLock, type: null } })), last_cursor: `0x${addressPages}` } })
})
assert.equal(addressPages, 5)
assert.equal(truncatedScan.returned_cell_count, 500)
assert.equal(truncatedScan.truncated, true)
await assert.rejects(scanAddress({ address: 'invalid', network: 'mainnet' }, fakeFetch), InspectError)

assert.equal(describeVmReference('data').vm_version, 'CKB-VM v0')
assert.equal(describeVmReference('data1').vm_version, 'CKB-VM v1')
assert.equal(describeVmReference('data2').vm_version, 'CKB-VM v2')
assert.equal(describeVmReference('type').fixed, false)

const joyMatch = lookupKnownScript({ code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323', hash_type: 'type' }, 'mainnet')
assert.equal(joyMatch?.id, 'JoyId')
assert.equal(joyMatch?.is_standard, true)
assert.ok(joyMatch?.type_id_script)

const xudtMatch = lookupKnownScript({ code_hash: '0x50bd8d6680b8b9cf98b73f3c08faf8b2a21914311954118ad6609be6e78a1b95', hash_type: 'data1' }, 'mainnet')
assert.equal(xudtMatch?.label, 'xUDT')

const openLock = lookupKnownScript({ code_hash: '0x3b521cc4b552f109d092d8cc468a8048acb53c5952dbe769d2b2f9cf6e47f7f1', hash_type: 'data1' }, 'mainnet')
assert.equal(openLock?.caution, 'open-lock')
assert.equal(openLock?.is_standard, false)

const sporeBin = matchPublishedBinary('0x4a4dce1df3dffff7f8b2cd7dff7303df3b6150c9788cb75dcf6747247132b9f5')
assert.equal(sporeBin.matched, true)
assert.match(sporeBin.release_label ?? '', /Spore DOB/)
assert.equal(matchPublishedBinary(`0x${'1'.repeat(64)}`).matched, false)

const zeroSince = decodeSinceHex('0x0000000000000000')
assert.equal(zeroSince.active, false)
const relBlockSince = decodeSinceHex('0x0a00000000000080')
assert.equal(relBlockSince.active, true)
assert.equal(relBlockSince.mode, 'relative')
assert.equal(relBlockSince.metric, 'block')
assert.equal(relBlockSince.value, '10')
const absEpochSince = decodeSinceHex('0x0500000000000020')
assert.equal(absEpochSince.mode, 'absolute')
assert.equal(absEpochSince.metric, 'epoch')
assert.equal(absEpochSince.value, '5')
const relTsSince = decodeSinceHex('0x60090000000000c0')
assert.equal(relTsSince.mode, 'relative')
assert.equal(relTsSince.metric, 'timestamp')
assert.equal(relTsSince.value, '2400s')
assert.throws(() => decodeSinceHex('0x1234'))

{
  // Build a valid 2-of-3 multisig WitnessArgs payload: S=0, R=1, M=2, N=3
  const config = new Uint8Array(4 + 20 * 3)
  config.set([0, 1, 2, 3], 0)
  config.fill(0x11, 4, 24)
  config.fill(0x22, 24, 44)
  config.fill(0x33, 44, 64)
  const multisigHash160 = ccc.hashCkb(config).slice(0, 42).toLowerCase()
  const lockBytes = new Uint8Array(config.length + 65 * 2)
  lockBytes.set(config, 0)
  const lockFieldLen = lockBytes.length
  const totalSize = 16 + 4 + lockFieldLen
  const witness = new Uint8Array(totalSize)
  const view = new DataView(witness.buffer)
  view.setUint32(0, totalSize, true)
  view.setUint32(4, 16, true)
  view.setUint32(8, totalSize, true)
  view.setUint32(12, totalSize, true)
  view.setUint32(16, lockFieldLen, true)
  witness.set(lockBytes, 20)
  const witnessHex = ccc.hexFrom(witness)

  const verified = decodeMultisigFromWitness(witnessHex, multisigHash160)
  assert.ok(verified)
  assert.equal(verified.threshold, 2)
  assert.equal(verified.signers, 3)
  assert.equal(verified.require_first_n, 1)
  assert.equal(decodeMultisigFromWitness(witnessHex, `0x${'f'.repeat(40)}`), null)
  assert.equal(decodeMultisigFromWitness('0x1234', multisigHash160), null)

  const multiAuth = assessCodeCellLock({
    code_hash: '0x5c5069eb0857efc65e1bca0c07df34c31663b3622fd3876c876320fc9634e2a8',
    hash_type: 'type',
    args: `${multisigHash160}0a00000000000080`,
  }, 'mainnet', [witnessHex])
  assert.equal(multiAuth.authority_mode, 'multisig')
  assert.equal(multiAuth.multisig?.threshold, 2)
  assert.equal(multiAuth.multisig?.signers, 3)
  assert.equal(multiAuth.timelock?.active, true)
  assert.match(multiAuth.summary_en, /2-of-3 multisig/)
}

const zeroBurn = assessCodeCellLock({ code_hash: `0x${'0'.repeat(64)}`, hash_type: 'data', args: '0x' }, 'mainnet')
assert.equal(zeroBurn.authority_mode, 'frozen')
const secpBurn = assessCodeCellLock({ code_hash: secpLock.code_hash, hash_type: 'type', args: `0x${'0'.repeat(40)}` }, 'mainnet')
assert.equal(secpBurn.authority_mode, 'frozen')
const alwaysSucc = assessCodeCellLock({ code_hash: '0x3b521cc4b552f109d092d8cc468a8048acb53c5952dbe769d2b2f9cf6e47f7f1', hash_type: 'data1', args: '0x' }, 'mainnet')
assert.equal(alwaysSucc.authority_mode, 'open-anyone')
const omniEvm = assessCodeCellLock({ code_hash: '0x9b819793a64463aed77c615d6cb226eea5487ccfc0783043a587254cda2b6f26', hash_type: 'type', args: `0x01${'a'.repeat(40)}00` }, 'mainnet')
assert.equal(omniEvm.authority_mode, 'ecosystem-wallet')
assert.match(omniEvm.omnilock_auth_mode ?? '', /Ethereum/)
const customLock = assessCodeCellLock({ code_hash: `0x${'e'.repeat(64)}`, hash_type: 'data1', args: '0x1234' }, 'mainnet')
assert.equal(customLock.authority_mode, 'unknown')

{
  const op1 = ccc.OutPoint.from({ txHash: `0x${'11'.repeat(32)}`, index: 0 })
  const op2 = ccc.OutPoint.from({ txHash: `0x${'22'.repeat(32)}`, index: 3 })
  const encodedDepGroup = ccc.hexFrom(ccc.mol.fixedItemVec(ccc.OutPoint).encode([op1, op2]))
  const unpacked = unpackDepGroupOutPoints(encodedDepGroup)
  assert.equal(unpacked.length, 2)
  assert.equal(unpacked[0].tx_hash, `0x${'11'.repeat(32)}`)
  assert.equal(unpacked[0].index, '0x0')
  assert.equal(unpacked[1].tx_hash, `0x${'22'.repeat(32)}`)
  assert.equal(unpacked[1].index, '0x3')
  assert.deepEqual(unpackDepGroupOutPoints('0x010000001234'), [])
  assert.deepEqual(unpackDepGroupOutPoints('invalid'), [])
}

{
  // Test Known Script O(1) exact Type ID lookup (JoyID mainnet)
  const joyTypeScript = {
    code_hash: '0x00000000000000000000000000000000000000000000000000545950455f4944',
    hash_type: 'type',
    args: '0x2d1f2d4d1514ccc3bb4f04f5437a5ae30d00636ee57cedd2c70ab3ea75b62adc',
  }
  const joyCodeHash = ccc.Script.from({
    codeHash: joyTypeScript.code_hash,
    hashType: joyTypeScript.hash_type,
    args: joyTypeScript.args,
  }).hash().toLowerCase()
  assert.equal(joyCodeHash, '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323')

  const joyTxHash = `0x${'55'.repeat(32)}`
  const joyCell = {
    out_point: { tx_hash: joyTxHash, index: '0x0' },
    block_number: '0x200',
    output: { capacity: '0x2540be400', lock: secpLock, type: joyTypeScript },
  }
  let exactFilterSeen = null
  const joyReport = await analyzeScript({
    script: { code_hash: joyCodeHash, hash_type: 'type', args: '0x' },
    network: 'mainnet',
  }, async (_url, init) => {
    const req = JSON.parse(init.body)
    if (req.method === 'get_cells') {
      exactFilterSeen = req.params[0]
      return Response.json({ id: req.id, result: { objects: [joyCell], last_cursor: '' } })
    }
    if (req.method === 'get_indexer_tip') return Response.json({ id: req.id, result: { block_number: '0x200', block_hash: joyTxHash } })
    if (req.method === 'get_transaction') return Response.json({
      id: req.id,
      result: {
        transaction: { hash: joyTxHash, inputs: [], outputs: [joyCell.output], outputs_data: ['0x1234'], witnesses: [] },
        tx_status: { status: 'committed', block_number: '0x200' },
      },
    })
    throw new Error(`Unexpected ${req.method}`)
  })
  assert.equal(exactFilterSeen.script_search_mode, 'exact')
  assert.equal(joyReport.search.resolution_method, 'known-type-id')
  assert.equal(joyReport.known_script?.id, 'JoyId')
  assert.equal(joyReport.vm_info.hash_type, 'type')

  // Test hint_tx_hash resolving a custom non-Type-ID Type Script + historical multisig witness
  const customType = { code_hash: `0x${'77'.repeat(32)}`, hash_type: 'data1', args: '0xabcd' }
  const customCodeHash = ccc.Script.from({ codeHash: customType.code_hash, hashType: customType.hash_type, args: customType.args }).hash().toLowerCase()
  const config = new Uint8Array(4 + 20 * 2)
  config.set([0, 0, 2, 2], 0)
  config.fill(0x44, 4, 24)
  config.fill(0x55, 24, 44)
  const msHash160 = ccc.hashCkb(config).slice(0, 42).toLowerCase()
  const lockBytes = new Uint8Array(config.length + 65 * 2)
  lockBytes.set(config, 0)
  const totalSize = 20 + lockBytes.length
  const wBuf = new Uint8Array(totalSize)
  const wView = new DataView(wBuf.buffer)
  wView.setUint32(0, totalSize, true)
  wView.setUint32(4, 16, true)
  wView.setUint32(8, totalSize, true)
  wView.setUint32(12, totalSize, true)
  wView.setUint32(16, lockBytes.length, true)
  wBuf.set(lockBytes, 20)
  const msWitness = ccc.hexFrom(wBuf)
  const msLock = {
    code_hash: '0x5c5069eb0857efc65e1bca0c07df34c31663b3622fd3876c876320fc9634e2a8',
    hash_type: 'type',
    args: msHash160,
  }
  const v1Hash = `0x${'66'.repeat(32)}`
  const v2Hash = `0x${'88'.repeat(32)}`
  const usageHash = `0x${'99'.repeat(32)}`
  const v1Out = { capacity: '0x2540be400', lock: msLock, type: customType }
  const v2Out = { capacity: '0x2540be400', lock: msLock, type: customType }
  const v2Cell = { out_point: { tx_hash: v2Hash, index: '0x0' }, block_number: '0x301', output: v2Out }
  const hintReport = await analyzeScript({
    script: { code_hash: customCodeHash, hash_type: 'type', args: '0x' },
    network: 'mainnet',
    hint_tx_hash: usageHash,
  }, async (_url, init) => {
    const req = JSON.parse(init.body)
    if (req.method === 'get_transaction') {
      const h = req.params[0]
      if (h === usageHash) {
        return Response.json({
          id: req.id,
          result: {
            transaction: {
              hash: usageHash,
              cell_deps: [{ out_point: { tx_hash: v2Hash, index: '0x0' }, dep_type: 'code' }],
              inputs: [],
              outputs: [],
              outputs_data: [],
              witnesses: [],
            },
            tx_status: { status: 'committed', block_number: '0x302' },
          },
        })
      }
      if (h === v2Hash) {
        return Response.json({
          id: req.id,
          result: {
            transaction: {
              hash: v2Hash,
              inputs: [{ previous_output: { tx_hash: v1Hash, index: '0x0' } }],
              outputs: [v2Out],
              outputs_data: ['0xdeadbeef'],
              witnesses: [msWitness],
            },
            tx_status: { status: 'committed', block_number: '0x301' },
          },
        })
      }
      if (h === v1Hash) {
        return Response.json({
          id: req.id,
          result: {
            transaction: { hash: v1Hash, inputs: [], outputs: [v1Out], outputs_data: ['0x1234'], witnesses: [] },
            tx_status: { status: 'committed', block_number: '0x300' },
          },
        })
      }
    }
    if (req.method === 'get_cells') return Response.json({ id: req.id, result: { objects: [v2Cell], last_cursor: '' } })
    if (req.method === 'get_indexer_tip') return Response.json({ id: req.id, result: { block_number: '0x302', block_hash: usageHash } })
    throw new Error(`Unexpected ${req.method}`)
  })
  assert.equal(hintReport.search.resolution_method, 'tx-hint')
  assert.equal(hintReport.history.versions.length, 2)
  assert.equal(hintReport.code_cell?.data_bytes, 4)
  assert.equal(hintReport.code_cell?.lock_details.authority_mode, 'multisig')
  assert.equal(hintReport.code_cell?.lock_details.multisig?.threshold, 2)
  assert.equal(hintReport.code_cell?.lock_details.multisig?.signers, 2)
}

{
  // Test inspectTransaction with dep_group unpacking + input/output grouping
  const depGroupTxHash = `0x${'12'.repeat(32)}`
  const codeDepTxHash = `0x${'34'.repeat(32)}`
  const inputTxHash = `0x${'56'.repeat(32)}`
  const targetTxHash = `0x${'78'.repeat(32)}`
  const codeData = '0x001122334455'
  const codeDataHash = ccc.hashCkb(ccc.bytesFrom(codeData)).toLowerCase()
  const depGroupPayload = ccc.hexFrom(ccc.mol.fixedItemVec(ccc.OutPoint).encode([
    ccc.OutPoint.from({ txHash: codeDepTxHash, index: 0 }),
  ]))
  const customOutType = { code_hash: codeDataHash, hash_type: 'data2', args: '0x01' }
  const txReport = await inspectTransaction({ tx_hash: targetTxHash, network: 'mainnet' }, async (_url, init) => {
    const req = JSON.parse(init.body)
    if (req.method !== 'get_transaction') throw new Error(`Unexpected ${req.method}`)
    const h = req.params[0]
    if (h === targetTxHash) {
      return Response.json({
        id: req.id,
        result: {
          transaction: {
            hash: targetTxHash,
            cell_deps: [{ out_point: { tx_hash: depGroupTxHash, index: '0x0' }, dep_type: 'dep_group' }],
            inputs: [{ previous_output: { tx_hash: inputTxHash, index: '0x0' } }],
            outputs: [{ capacity: '0x174876e800', lock: secpLock, type: customOutType }],
            outputs_data: ['0x'],
            witnesses: [],
          },
          tx_status: { status: 'committed', block_number: '0x400', block_hash: targetTxHash },
        },
      })
    }
    if (h === depGroupTxHash) {
      return Response.json({
        id: req.id,
        result: {
          transaction: {
            hash: depGroupTxHash,
            outputs: [{ capacity: '0x1', lock: secpLock, type: null }],
            outputs_data: [depGroupPayload],
          },
          tx_status: { status: 'committed', block_number: '0x10' },
        },
      })
    }
    if (h === codeDepTxHash) {
      return Response.json({
        id: req.id,
        result: {
          transaction: {
            hash: codeDepTxHash,
            outputs: [{ capacity: '0x1', lock: secpLock, type: null }],
            outputs_data: [codeData],
          },
          tx_status: { status: 'committed', block_number: '0x11' },
        },
      })
    }
    if (h === inputTxHash) {
      return Response.json({
        id: req.id,
        result: {
          transaction: {
            hash: inputTxHash,
            outputs: [{ capacity: '0x174876e800', lock: secpLock, type: null }],
            outputs_data: ['0x'],
          },
          tx_status: { status: 'committed', block_number: '0x399' },
        },
      })
    }
    throw new Error(`Unknown tx ${h}`)
  })
  assert.equal(txReport.kind, 'transaction')
  assert.equal(txReport.code_deps.length, 1)
  assert.equal(txReport.code_deps[0].data_bytes, 6)
  const outTypeRow = txReport.scripts.find((s) => s.role === 'output-type')
  assert.ok(outTypeRow)
  assert.equal(outTypeRow.vm_info.vm_version, 'CKB-VM v2')
  assert.equal(outTypeRow.matched_code_cell?.data_hash, codeDataHash)

  // Test cachedLookup in-flight coalescing
  let inflightCalls = 0
  const [a, b] = await Promise.all([
    cachedLookup('coalesce-key', async () => {
      await new Promise((r) => setTimeout(r, 15))
      return ++inflightCalls
    }),
    cachedLookup('coalesce-key', async () => {
      await new Promise((r) => setTimeout(r, 15))
      return ++inflightCalls
    }),
  ])
  assert.equal(a, 1)
  assert.equal(b, 1)
  assert.equal(inflightCalls, 1)
}

{
  // Pre-Sign Guard 4-tier classification + Off/Smart/Strict + TOFU diff escalation
  const joyGuardSmart = evaluateScriptGuard(report, 'smart')
  assert.equal(joyGuardSmart.overall_level, 'upgradeable-custom') // synthetic typeHash isn't JoyID
  assert.equal(joyGuardSmart.would_prompt, true)

  const realJoyGuard = evaluateScriptGuard({
    script: { code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323', hash_type: 'type', args: '0x' },
    known_script: joyMatch,
    vm_info: describeVmReference('type'),
  }, 'smart')
  assert.equal(realJoyGuard.overall_level, 'standard')
  assert.equal(realJoyGuard.would_prompt, false)
  assert.equal(evaluateScriptGuard({
    script: { code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323', hash_type: 'type', args: '0x' },
    known_script: joyMatch,
  }, 'strict').would_prompt, true)

  const fixedCustomGuard = evaluateScriptGuard({
    script: { code_hash: `0x${'2'.repeat(64)}`, hash_type: 'data2', args: '0x' },
    known_script: null,
    vm_info: describeVmReference('data2'),
  }, 'smart')
  assert.equal(fixedCustomGuard.overall_level, 'fixed-custom')
  assert.equal(fixedCustomGuard.would_prompt, false)

  const tofuEscalated = evaluateScriptGuard({
    script: { code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323', hash_type: 'type', args: '0x' },
    known_script: joyMatch,
    diff: { kind: 'code-upgraded', summary_en: 'Binary changed' },
  }, 'smart')
  assert.equal(tofuEscalated.overall_level, 'critical')
  assert.equal(tofuEscalated.action, 'block-recommended')

  const addrGuard = evaluateAddressGuard({
    lock: secpLock,
    lock_known_script: lookupKnownScript(secpLock, 'mainnet'),
    scripts: [{ script: { code_hash: `0x${'2'.repeat(64)}`, hash_type: 'data1', args: '0x' }, known_script: null }],
  }, 'smart')
  assert.equal(addrGuard.overall_level, 'fixed-custom')

  const txGuard = evaluateTransactionGuard({
    scripts: [{ role: 'output-lock', script: { code_hash: '0x3b521cc4b552f109d092d8cc468a8048acb53c5952dbe769d2b2f9cf6e47f7f1', hash_type: 'data1', args: '0x' }, known_script: openLock }],
  }, 'smart')
  assert.equal(txGuard.overall_level, 'critical')
  assert.equal(evaluateScriptGuard({ script: secpLock, known_script: openLock }, 'off').would_prompt, false)

  assert.equal(detectInspectInput('ckb1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqwgx292hnvmn6urxf77935y2258246h8d43q969f').kind, 'address')
  assert.equal(detectInspectInput(`0x${'a'.repeat(64)}`).kind, 'tx')
  assert.equal(detectInspectInput('{"code_hash":"0x"}').kind, 'script')
  assert.equal(detectInspectInput('hello').kind, 'invalid')
  assert.equal(GUARD_DEMO_SCENARIOS.length, 6)
  for (const scenario of GUARD_DEMO_SCENARIOS) {
    const detected = detectInspectInput(scenario.input_text)
    assert.ok(detected.kind === 'address' || detected.kind === 'tx' || detected.kind === 'script')
    assert.equal(/0x(?:2{64}|9{64})/.test(scenario.input_text), false)
  }

  const baselineRaw = JSON.parse(fs.readFileSync(new URL('../evidence/testnet-pudge/watchlist-baseline.json', import.meta.url), 'utf8'))
  const validatedBaseline = normalizeSaved(baselineRaw)
  assert.equal(validatedBaseline.length, 2)
  assert.equal(validatedBaseline.every((entry) => entry.network === 'testnet' && Boolean(entry.snapshot?.data_hash)), true)

  // Multi-endpoint RPC failover & sticky promotion
  resetPreferredEndpoints()
  const triedUrls = []
  const healthFailover = await providerHealth('mainnet', async (url) => {
    triedUrls.push(String(url))
    if (String(url).includes('ckbapp.dev')) {
      return new Response('gateway timeout', { status: 503 })
    }
    return Response.json({ id: 1, jsonrpc: '2.0', result: { block_number: '0x1234', block_hash: txHash } })
  })
  assert.equal(triedUrls.length, 2)
  assert.match(triedUrls[0], /ckbapp\.dev/)
  assert.match(triedUrls[1], /mainnet\.ckb\.dev/)
  assert.equal(healthFailover.provider, 'https://mainnet.ckb.dev')
  const stickyCallUrls = []
  await providerHealth('mainnet', async (url) => {
    stickyCallUrls.push(String(url))
    return Response.json({ id: 1, jsonrpc: '2.0', result: { block_number: '0x1235', block_hash: txHash } })
  })
  assert.deepEqual(stickyCallUrls, ['https://mainnet.ckb.dev/'])
  resetPreferredEndpoints()

  // Watchlist snapshots & diff + Markdown export
  const snapA = extractSnapshot(report, '2026-12-05T07:00:00Z')
  assert.ok(snapA)
  assert.equal(diffSnapshots(snapA, snapA).kind, 'unchanged')
  assert.equal(diffSnapshots(snapA, { ...snapA, data_hash: `0x${'f'.repeat(64)}` }).kind, 'code-upgraded')
  assert.equal(diffSnapshots(snapA, { ...snapA, lock_hash: `0x${'e'.repeat(64)}` }).kind, 'authority-changed')
  assert.equal(diffSnapshots(snapA, { ...snapA, out_point: `${txHash}:1` }).kind, 'cell-moved')

  const md = buildMarkdownReport(report, joyGuardSmart, 'en')
  assert.match(md, /# CKB Upgrade Watch Report \(mainnet\)/)
  assert.match(md, /CCC Pre-Sign Guard/)
  assert.match(md, /Verified Replacement History/)
}

console.log('Upgrade Watch parser, scan, chain analysis, history, ambiguity, and provider-error checks passed.')
