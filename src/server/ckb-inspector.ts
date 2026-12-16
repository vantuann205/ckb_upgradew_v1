import { ccc } from '@ckb-ccc/ccc'
import { lookupKnownScript } from '../shared/known-scripts.ts'
import { describeVmReference } from '../shared/vm-semantics.ts'
import { matchPublishedBinary } from '../shared/binary-catalog.ts'
import { assessCodeCellLock } from '../shared/lock-authority.ts'
import { unpackDepGroupOutPoints } from './dep-group.ts'

export type Network = 'mainnet' | 'testnet'
export type Script = { code_hash: string; hash_type: 'data' | 'data1' | 'data2' | 'type'; args: string }

const TYPE_ID_CODE_HASH = '0x00000000000000000000000000000000000000000000000000545950455f4944'
const PAGE_LIMIT = 100
const ADDRESS_CELL_LIMIT = 500
const TYPE_ID_CELL_LIMIT = 2_000
const HISTORY_LIMIT = 25
const HISTORY_RPC_LIMIT = 100
const RPC_TIMEOUT_MS = Math.max(1_500, Number(process.env.CKB_RPC_TIMEOUT_MS) || 5_500)

function uniqueUrls(candidates: Array<string | undefined>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of candidates) {
    const trimmed = raw?.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

const NETWORKS: Record<Network, { rpcUrls: string[]; indexerUrls: string[] }> = {
  mainnet: {
    rpcUrls: uniqueUrls([
      process.env.CKB_MAINNET_RPC_URL,
      process.env.CKB_MAINNET_RPC_FALLBACK_URL,
      'https://mainnet.ckbapp.dev/',
      'https://mainnet.ckb.dev/',
    ]),
    indexerUrls: uniqueUrls([
      process.env.CKB_MAINNET_INDEXER_URL,
      process.env.CKB_MAINNET_INDEXER_FALLBACK_URL,
      'https://mainnet.ckbapp.dev/',
      'https://mainnet.ckb.dev/',
    ]),
  },
  testnet: {
    rpcUrls: uniqueUrls([
      process.env.CKB_TESTNET_RPC_URL,
      process.env.CKB_TESTNET_RPC_FALLBACK_URL,
      'https://testnet.ckbapp.dev/',
      'https://testnet.ckb.dev/',
    ]),
    indexerUrls: uniqueUrls([
      process.env.CKB_TESTNET_INDEXER_URL,
      process.env.CKB_TESTNET_INDEXER_FALLBACK_URL,
      'https://testnet.ckbapp.dev/',
      'https://testnet.ckb.dev/',
    ]),
  },
}

const clientCache = new Map<Network, ccc.Client>()
function clientForNetwork(network: Network): ccc.Client {
  let client = clientCache.get(network)
  if (!client) {
    client = network === 'mainnet' ? new ccc.ClientPublicMainnet() : new ccc.ClientPublicTestnet()
    clientCache.set(network, client)
  }
  return client
}

const preferredEndpoint = new Map<string, string>()

/**
 * Reset sticky RPC endpoint selection (useful in isolated tests).
 */
export function resetPreferredEndpoints() {
  preferredEndpoint.clear()
}

export async function providerHealth(network: Network, fetcher: RpcFetch = fetch) {
  const started = Date.now()
  const { result: tip, endpoint } = await rpcWithEndpoint<{ block_number: string; block_hash: string }>(
    NETWORKS[network].indexerUrls,
    `${network}:indexer`,
    'get_indexer_tip',
    [],
    fetcher,
  )
  if (!tip?.block_number) throw new InspectError('The CKB indexer did not return a tip.', 502)
  const url = new URL(endpoint)
  return { network, block_number: tip.block_number, block_hash: tip.block_hash, latency_ms: Date.now() - started, provider: url.origin }
}

type Json = Record<string, any>
type RpcFetch = typeof fetch

export class InspectError extends Error {
  readonly status: number
  constructor(message: string, status = 400) { super(message); this.status = status }
}

export function parseScript(value: unknown): Script {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new InspectError('Script must be a JSON object.')
  const script = value as Record<string, unknown>
  if (typeof script.code_hash !== 'string' || !/^0x[\da-fA-F]{64}$/.test(script.code_hash)) throw new InspectError('code_hash must contain exactly 32 bytes.')
  if (!['data', 'data1', 'data2', 'type'].includes(String(script.hash_type))) throw new InspectError('hash_type must be data, data1, data2, or type.')
  if (typeof script.args !== 'string' || script.args.length > 8_194 || !/^0x(?:[\da-fA-F]{2})*$/.test(script.args)) throw new InspectError('args must be even-length hex data, up to 4 KB.')
  return { code_hash: script.code_hash.toLowerCase(), hash_type: script.hash_type as Script['hash_type'], args: script.args.toLowerCase() }
}

function getNetwork(network: unknown): Network {
  if (network !== 'mainnet' && network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
  return network
}

async function rpcSingle<T>(url: string, method: string, params: unknown[], fetcher: RpcFetch): Promise<T> {
  let response: Response
  try {
    response = await fetcher(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    })
  } catch {
    throw new InspectError('The CKB data provider did not respond. Try again shortly.', 503)
  }
  if (!response.ok) throw new InspectError(`The CKB data provider returned HTTP ${response.status}.`, 502)
  let payload: Json
  try { payload = await response.json() as Json } catch { throw new InspectError('The CKB data provider returned invalid JSON.', 502) }
  if (payload.error) throw new InspectError('The CKB data provider could not complete this lookup.', 502)
  return payload.result as T
}

function orderedEndpoints(urls: string[], stickyKey: string): string[] {
  const sticky = preferredEndpoint.get(stickyKey)
  if (!sticky || !urls.includes(sticky)) return urls
  return [sticky, ...urls.filter((u) => u !== sticky)]
}

async function rpcWithEndpoint<T>(
  urls: string[],
  stickyKey: string,
  method: string,
  params: unknown[],
  fetcher: RpcFetch,
): Promise<{ result: T; endpoint: string }> {
  const candidates = orderedEndpoints(urls, stickyKey)
  let lastError: unknown = null
  for (const endpoint of candidates) {
    try {
      const result = await rpcSingle<T>(endpoint, method, params, fetcher)
      preferredEndpoint.set(stickyKey, endpoint)
      return { result, endpoint }
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof InspectError
    ? lastError
    : new InspectError('The CKB data provider did not respond. Try again shortly.', 503)
}

async function rpc<T>(urls: string[], stickyKey: string, method: string, params: unknown[], fetcher: RpcFetch): Promise<T> {
  const { result } = await rpcWithEndpoint<T>(urls, stickyKey, method, params, fetcher)
  return result
}

async function cellsForScript(
  endpoints: string[],
  stickyKey: string,
  script: Json,
  scriptType: 'lock' | 'type',
  mode: 'exact' | 'prefix',
  maximum: number,
  fetcher: RpcFetch,
  order: 'asc' | 'desc' = 'asc',
) {
  const cells: Json[] = []
  let cursor: string | undefined
  do {
    const limit = Math.min(PAGE_LIMIT, maximum - cells.length)
    const page = await rpc<{ objects: Json[]; last_cursor: string }>(endpoints, stickyKey, 'get_cells', [
      { script, script_type: scriptType, script_search_mode: mode, with_data: false },
      order, `0x${limit.toString(16)}`, ...(cursor ? [cursor] : []),
    ], fetcher)
    if (!Array.isArray(page?.objects)) throw new InspectError('The CKB indexer returned an unexpected cell page.', 502)
    cells.push(...page.objects)
    cursor = page.last_cursor && page.objects?.length === limit ? page.last_cursor : undefined
  } while (cursor && cells.length < maximum)
  return { cells, truncated: Boolean(cursor) }
}

function toScript(value: Json | null): Script | null {
  if (!value) return null
  try { return parseScript(value) } catch { return null }
}

function scriptKey(script: Script) { return `${script.code_hash}:${script.hash_type}:${script.args}` }

function toCellGroup(cells: Json[], select: (cell: Json) => Json | null, network: Network) {
  const grouped = new Map<string, {
    script: Script
    cell_count: number
    capacity_shannons: string
    known_script: ReturnType<typeof lookupKnownScript>
    vm_info: ReturnType<typeof describeVmReference>
  }>()
  for (const cell of cells) {
    const script = toScript(select(cell))
    if (!script) continue
    const key = scriptKey(script)
    const row = grouped.get(key) ?? {
      script,
      cell_count: 0,
      capacity_shannons: '0',
      known_script: lookupKnownScript(script, network),
      vm_info: describeVmReference(script.hash_type),
    }
    row.cell_count++
    row.capacity_shannons = (BigInt(row.capacity_shannons) + BigInt(cell.output.capacity)).toString()
    grouped.set(key, row)
  }
  return [...grouped.values()].sort((a, b) => b.cell_count - a.cell_count)
}

export async function scanAddress(input: { address: unknown; network: unknown }, fetcher: RpcFetch = fetch) {
  const network = getNetwork(input.network)
  if (typeof input.address !== 'string' || input.address.length > 200) throw new InspectError('Enter a valid CKB address.')
  const config = NETWORKS[network]
  const client = clientForNetwork(network)
  let lock: Script
  try {
    const address = await ccc.Address.fromString(input.address.trim(), client)
    lock = parseScript({ code_hash: address.script.codeHash, hash_type: address.script.hashType, args: address.script.args })
  } catch (error) {
    if (error instanceof InspectError) throw error
    throw new InspectError('This address is invalid or belongs to the other network.')
  }

  const searchKey = { script: lock, script_type: 'lock', script_search_mode: 'exact' }
  const indexerKey = `${network}:indexer`
  const [found, capacity] = await Promise.all([
    cellsForScript(config.indexerUrls, indexerKey, lock, 'lock', 'exact', ADDRESS_CELL_LIMIT, fetcher),
    rpc<{ capacity: string; block_hash: string; block_number: string } | null>(config.indexerUrls, indexerKey, 'get_cells_capacity', [searchKey], fetcher),
  ])
  const scripts = toCellGroup(found.cells, (cell) => cell.output.type, network)
  const locks = toCellGroup(found.cells, (cell) => cell.output.lock, network)
  return {
    kind: 'address' as const,
    network,
    address: input.address.trim(),
    lock,
    lock_known_script: lookupKnownScript(lock, network),
    lock_details: assessCodeCellLock(lock, network),
    block: capacity ? { number: capacity.block_number, hash: capacity.block_hash } : null,
    total_capacity_shannons: capacity?.capacity ? BigInt(capacity.capacity).toString() : '0',
    returned_cell_count: found.cells.length,
    truncated: found.truncated,
    scripts,
    locks,
  }
}

async function readTransaction(network: Network, hash: string, fetcher: RpcFetch) {
  const result = await rpc<Json>(NETWORKS[network].rpcUrls, `${network}:rpc`, 'get_transaction', [hash], fetcher)
  if (!result?.transaction || result.tx_status?.status !== 'committed') return null
  return result
}

function scriptHash(script: Script) {
  return ccc.Script.from({ codeHash: script.code_hash, hashType: script.hash_type, args: script.args }).hash().toLowerCase()
}

async function traceHistory(network: Network, first: Json, typeScript: Script, fetcher: RpcFetch) {
  const history: Json[] = []
  const upgradeWitnesses: string[] = []
  const targetHash = scriptHash(typeScript)
  let current = first
  const seen = new Set<string>()
  const transactions = new Map<string, Promise<Json | null>>()
  let transactionReads = 0
  let complete = false
  const readCachedTransaction = (hash: string) => {
    const cached = transactions.get(hash)
    if (cached) return cached
    if (transactionReads >= HISTORY_RPC_LIMIT) return null
    transactionReads++
    const result = readTransaction(network, hash, fetcher)
    transactions.set(hash, result)
    return result
  }

  for (let step = 0; step < HISTORY_LIMIT; step++) {
    const outPoint = current.out_point
    const key = `${outPoint.tx_hash}:${outPoint.index}`
    if (seen.has(key)) break
    seen.add(key)
    const resultPromise = readCachedTransaction(outPoint.tx_hash)
    if (!resultPromise) return { history: history.reverse(), upgrade_witnesses: upgradeWitnesses, complete: false, reason: 'History search stopped at the 100-request limit.' }
    const result = await resultPromise
    if (!result) break
    const tx = result.transaction
    const index = Number(BigInt(outPoint.index))
    const output = tx.outputs[index]
    const data = tx.outputs_data[index]
    if (!output || !data || !output.type || scriptHash(parseScript(output.type)) !== targetHash) break
    const rawBytes = ccc.bytesFrom(data)
    history.push({
      out_point: outPoint,
      transaction_hash: tx.hash,
      block_number: result.tx_status.block_number,
      data_hash: ccc.hashCkb(rawBytes).toLowerCase(),
      data_bytes: rawBytes.length,
      lock: parseScript(output.lock),
    })

    let previous: Json | null = null
    const inputs = tx.inputs as Json[]
    const witnesses: string[] = Array.isArray(tx.witnesses) ? tx.witnesses : []
    for (let offset = 0; offset < inputs.length; offset += 25) {
      const batch = inputs.slice(offset, offset + 25)
      const requests = batch.map((input) => readCachedTransaction(input.previous_output.tx_hash))
      if (requests.some((request) => request === null)) return { history: history.reverse(), upgrade_witnesses: upgradeWitnesses, complete: false, reason: 'History search stopped at the 100-request limit.' }
      const previousTransactions = await Promise.all(requests as Promise<Json | null>[])
      for (const [idx, previousTx] of previousTransactions.entries()) {
        const candidate = batch[idx].previous_output
        const previousOutput = previousTx?.transaction.outputs[Number(BigInt(candidate.index))]
        const previousType = toScript(previousOutput?.type)
        if (previousType && scriptHash(previousType) === targetHash) {
          if (previous) return { history: history.reverse(), upgrade_witnesses: upgradeWitnesses, complete: false, reason: 'More than one predecessor matched this Type Script.' }
          previous = { out_point: candidate }
          const inputWitness = witnesses[offset + idx]
          if (typeof inputWitness === 'string' && inputWitness.length > 10) upgradeWitnesses.push(inputWitness)
          for (const w of witnesses) {
            if (typeof w === 'string' && w.length > 10 && w !== inputWitness) upgradeWitnesses.push(w)
          }
        }
      }
    }
    if (!previous) { complete = true; break }
    current = previous
  }

  if (history.length === HISTORY_LIMIT) return { history: history.reverse(), upgrade_witnesses: upgradeWitnesses, complete: false, reason: 'History search stopped at the 25-version limit.' }
  const ordered = history.reverse()
  return { history: ordered, upgrade_witnesses: upgradeWitnesses, complete, reason: complete ? null : 'The full replacement history could not be verified.' }
}

export function parseTxHash(value: unknown, label = 'Transaction hash'): string {
  if (typeof value !== 'string' || !/^0x[\da-fA-F]{64}$/.test(value.trim())) {
    throw new InspectError(`${label} must be 32 bytes written as 0x followed by 64 hex characters.`)
  }
  return value.trim().toLowerCase()
}

async function resolveFromHintTransaction(
  network: Network,
  script: Script,
  hintTxHash: string,
  fetcher: RpcFetch,
): Promise<{
  typeMatchCells: Json[] | null
  fixedBinaryBytes: number | null
  fixedOutPoint: Json | null
}> {
  const txCache = new Map<string, Promise<Json | null>>()
  const fetchTx = (hash: string) => {
    const key = hash.toLowerCase()
    const hit = txCache.get(key)
    if (hit) return hit
    const p = readTransaction(network, key, fetcher)
    txCache.set(key, p)
    return p
  }

  const root = await fetchTx(hintTxHash)
  if (!root) return { typeMatchCells: null, fixedBinaryBytes: null, fixedOutPoint: null }
  const tx = root.transaction
  const outputs: Json[] = Array.isArray(tx.outputs) ? tx.outputs : []
  const outputsData: string[] = Array.isArray(tx.outputs_data) ? tx.outputs_data : []

  const checkCell = (output: Json | undefined, dataHex: string | undefined, outPoint: Json) => {
    if (!output) return { matchedType: null as Script | null, matchedFixedBytes: null as number | null, outPoint }
    if (script.hash_type === 'type') {
      const type = toScript(output.type)
      if (type && scriptHash(type) === script.code_hash) {
        return { matchedType: type, matchedFixedBytes: null, outPoint }
      }
    } else if (typeof dataHex === 'string' && /^0x(?:[\da-fA-F]{2})*$/.test(dataHex)) {
      const bytes = ccc.bytesFrom(dataHex)
      if (ccc.hashCkb(bytes).toLowerCase() === script.code_hash) {
        return { matchedType: null, matchedFixedBytes: bytes.length, outPoint }
      }
    }
    return { matchedType: null, matchedFixedBytes: null, outPoint }
  }

  const findMatches = async (type: Script) => {
    const found = await cellsForScript(NETWORKS[network].indexerUrls, `${network}:indexer`, type, 'type', 'exact', 5, fetcher, 'desc')
    return { typeMatchCells: found.cells, fixedBinaryBytes: null as number | null, fixedOutPoint: null as Json | null }
  }

  for (let i = 0; i < outputs.length; i++) {
    const res = checkCell(outputs[i], outputsData[i], { tx_hash: hintTxHash, index: `0x${i.toString(16)}` })
    if (res.matchedType) return findMatches(res.matchedType)
    if (res.matchedFixedBytes !== null) {
      return { typeMatchCells: null, fixedBinaryBytes: res.matchedFixedBytes, fixedOutPoint: res.outPoint }
    }
  }

  const cellDeps: Json[] = Array.isArray(tx.cell_deps) ? tx.cell_deps.slice(0, 32) : []
  // Wave 1: prefetch all direct dep transactions concurrently
  await Promise.all(
    cellDeps
      .map((dep) => dep?.out_point?.tx_hash)
      .filter((h): h is string => typeof h === 'string')
      .map((h) => fetchTx(h).catch(() => null)),
  )

  // Wave 2: unpack all dep_group inner hashes and prefetch concurrently
  const innerGroupHashes: string[] = []
  for (const dep of cellDeps) {
    const op = dep?.out_point
    if (!op?.tx_hash || dep.dep_type !== 'dep_group') continue
    const depTx = await fetchTx(op.tx_hash)
    const idx = Number(BigInt(op.index ?? '0x0'))
    const depData = depTx?.transaction?.outputs_data?.[idx]
    if (typeof depData === 'string') {
      for (const inner of unpackDepGroupOutPoints(depData).slice(0, 16)) {
        innerGroupHashes.push(inner.tx_hash)
      }
    }
  }
  await Promise.all(innerGroupHashes.map((h) => fetchTx(h).catch(() => null)))

  for (const dep of cellDeps) {
    const op = dep?.out_point
    if (!op?.tx_hash) continue
    const depTx = await fetchTx(op.tx_hash)
    if (!depTx) continue
    const idx = Number(BigInt(op.index ?? '0x0'))
    const depOut = depTx.transaction?.outputs?.[idx]
    const depData = depTx.transaction?.outputs_data?.[idx]

    if (dep.dep_type === 'dep_group' && typeof depData === 'string') {
      const innerOps = unpackDepGroupOutPoints(depData).slice(0, 16)
      for (const inner of innerOps) {
        const innerTx = await fetchTx(inner.tx_hash)
        const innerIdx = Number(BigInt(inner.index))
        const res = checkCell(innerTx?.transaction?.outputs?.[innerIdx], innerTx?.transaction?.outputs_data?.[innerIdx], inner)
        if (res.matchedType) return findMatches(res.matchedType)
        if (res.matchedFixedBytes !== null) {
          return { typeMatchCells: null, fixedBinaryBytes: res.matchedFixedBytes, fixedOutPoint: res.outPoint }
        }
      }
      continue
    }

    const res = checkCell(depOut, depData, op)
    if (res.matchedType) return findMatches(res.matchedType)
    if (res.matchedFixedBytes !== null) {
      return { typeMatchCells: null, fixedBinaryBytes: res.matchedFixedBytes, fixedOutPoint: res.outPoint }
    }
  }

  return { typeMatchCells: null, fixedBinaryBytes: null, fixedOutPoint: null }
}

export async function analyzeScript(input: { script: unknown; network: unknown; hint_tx_hash?: unknown }, fetcher: RpcFetch = fetch) {
  const network = getNetwork(input.network)
  const script = parseScript(input.script)
  const vmInfo = describeVmReference(script.hash_type)
  const knownScript = lookupKnownScript(script, network)
  const hintTxHash = typeof input.hint_tx_hash === 'string' && input.hint_tx_hash.trim() !== ''
    ? parseTxHash(input.hint_tx_hash, 'Hint transaction hash')
    : null

  if (script.hash_type !== 'type') {
    const hintResolved = hintTxHash ? await resolveFromHintTransaction(network, script, hintTxHash, fetcher) : null
    return {
      kind: 'script' as const,
      network,
      script,
      reference: 'fixed' as const,
      known_script: knownScript,
      vm_info: vmInfo,
      published_binary: matchPublishedBinary(script.code_hash),
      summary: 'This hash type points to a specific code data hash. A replacement binary has a different hash.',
      code_cell: null,
      history: { versions: [], complete: true, reason: null },
      hint_tx_hash: hintTxHash,
      current_binary_bytes: hintResolved?.fixedBinaryBytes ?? null,
      hint_out_point: hintResolved?.fixedOutPoint ?? null,
    }
  }

  const config = NETWORKS[network]
  const indexerKey = `${network}:indexer`
  let resolutionMethod: 'tx-hint' | 'known-type-id' | 'type-id-scan' = 'type-id-scan'

  const hintResolved = hintTxHash ? await resolveFromHintTransaction(network, script, hintTxHash, fetcher) : null
  const cellsPromise = (() => {
    if (hintResolved?.typeMatchCells && hintResolved.typeMatchCells.length > 0) {
      resolutionMethod = 'tx-hint'
      return Promise.resolve({ cells: hintResolved.typeMatchCells, truncated: false })
    }
    if (knownScript?.type_id_script) {
      resolutionMethod = 'known-type-id'
      return cellsForScript(config.indexerUrls, indexerKey, knownScript.type_id_script, 'type', 'exact', 5, fetcher, 'desc')
    }
    const typeIdScript = { code_hash: TYPE_ID_CODE_HASH, hash_type: 'type', args: '0x' }
    return cellsForScript(config.indexerUrls, indexerKey, typeIdScript, 'type', 'prefix', TYPE_ID_CELL_LIMIT, fetcher, 'desc')
  })()

  const [indexed, indexerTip] = await Promise.all([
    cellsPromise,
    rpc<{ block_number: string; block_hash: string }>(config.indexerUrls, indexerKey, 'get_indexer_tip', [], fetcher).catch(() => null),
  ])

  const matches = hintResolved?.typeMatchCells && hintResolved.typeMatchCells.length > 0
    ? hintResolved.typeMatchCells
    : indexed.cells.filter((cell) => {
        const type = toScript(cell.output.type)
        return type && scriptHash(type) === script.code_hash
      })
  if (matches.length > 1) return {
    kind: 'script' as const,
    network,
    script,
    reference: 'type' as const,
    known_script: knownScript,
    vm_info: vmInfo,
    published_binary: null,
    summary: 'More than one live Type ID code cell matched this script hash. The report cannot choose which lock or history is authoritative.',
    code_cell: null,
    history: { versions: [], complete: false, reason: 'Multiple matching live code cells were found.' },
    search: { cells_checked: indexed.cells.length, complete: !indexed.truncated, resolution_method: resolutionMethod, block_number: indexerTip?.block_number ?? null, block_hash: indexerTip?.block_hash ?? null },
  }
  const match = matches[0]
  if (!match) return {
    kind: 'script' as const,
    network,
    script,
    reference: 'type' as const,
    known_script: knownScript,
    vm_info: vmInfo,
    published_binary: null,
    summary: indexed.truncated
      ? 'No matching Type ID code cell was found within the search limit. This is not proof that no matching cell exists.'
      : 'No live Type ID code cell with this hash was found. The reference may use a custom Type Script that this MVP cannot resolve.',
    code_cell: null,
    history: { versions: [], complete: false, reason: 'No matching live Type ID code cell was verified.' },
    search: { cells_checked: indexed.cells.length, complete: !indexed.truncated, resolution_method: resolutionMethod, block_number: indexerTip?.block_number ?? null, block_hash: indexerTip?.block_hash ?? null },
  }

  const typeScript = parseScript(match.output.type)
  const history = await traceHistory(network, match, typeScript, fetcher)
  const current = history.history.at(-1)
  const parsedLock = parseScript(match.output.lock)
  const lockDetails = assessCodeCellLock(parsedLock, network, history.upgrade_witnesses)
  const currentDataHash: string | null = current?.data_hash ?? null
  const publishedBinary = matchPublishedBinary(currentDataHash)
  const differences = history.history.slice(1).map((version, index) => ({
    from: history.history[index].data_hash,
    to: version.data_hash,
    code_changed: history.history[index].data_hash !== version.data_hash,
    transaction_hash: version.transaction_hash,
  }))
  return {
    kind: 'script' as const,
    network,
    script,
    reference: 'type' as const,
    known_script: knownScript,
    vm_info: vmInfo,
    published_binary: publishedBinary,
    summary: 'A live code cell using the matching Type ID was found. Its lock authorizes spending; its Type Script also constrains replacement outputs.',
    code_cell: {
      out_point: match.out_point,
      block_number: match.block_number,
      capacity_shannons: BigInt(match.output.capacity).toString(),
      lock: parsedLock,
      lock_hash: scriptHash(parsedLock),
      lock_assessment: lockDetails.summary_en,
      lock_details: lockDetails,
      data_bytes: typeof current?.data_bytes === 'number' ? current.data_bytes : null,
    },
    history: { versions: history.history, changes: differences, complete: history.complete, reason: history.reason },
    search: { cells_checked: indexed.cells.length, complete: !indexed.truncated, resolution_method: resolutionMethod, block_number: indexerTip?.block_number ?? null, block_hash: indexerTip?.block_hash ?? null },
    current_data_hash: currentDataHash,
    current_binary_bytes: typeof current?.data_bytes === 'number' ? current.data_bytes : null,
    hint_tx_hash: hintTxHash,
  }
}

const TX_MAX_DEPS = 32
const TX_MAX_INPUT_TXS = 20

export async function inspectTransaction(input: { tx_hash: unknown; network: unknown }, fetcher: RpcFetch = fetch) {
  const network = getNetwork(input.network)
  const txHash = parseTxHash(input.tx_hash)
  const txCache = new Map<string, Promise<Json | null>>()

  const fetchAnyTx = (hash: string) => {
    const key = hash.toLowerCase()
    const hit = txCache.get(key)
    if (hit) return hit
    const p = rpc<Json | null>(NETWORKS[network].rpcUrls, `${network}:rpc`, 'get_transaction', [key], fetcher)
      .then((res) => (res?.transaction ? res : null))
    txCache.set(key, p)
    return p
  }

  const root = await fetchAnyTx(txHash)
  if (!root?.transaction) {
    throw new InspectError('Transaction was not found on the selected CKB network.', 404)
  }

  const tx = root.transaction
  const rawCellDeps: Json[] = Array.isArray(tx.cell_deps) ? tx.cell_deps : []
  const rawInputs: Json[] = Array.isArray(tx.inputs) ? tx.inputs : []
  const rawOutputs: Json[] = Array.isArray(tx.outputs) ? tx.outputs : []
  const witnesses: string[] = Array.isArray(tx.witnesses) ? tx.witnesses : []

  const resolvedDeps: Json[] = []
  let truncatedDeps = rawCellDeps.length > TX_MAX_DEPS

  const pushCodeDep = (depOut: Json | undefined, depData: unknown, outPoint: Json, depType: string, viaDepGroup: Json | null) => {
    if (!depOut) return
    const lock = toScript(depOut.lock)
    const type = toScript(depOut.type)
    const bytes = typeof depData === 'string' && /^0x(?:[\da-fA-F]{2})*$/.test(depData) ? ccc.bytesFrom(depData) : new Uint8Array(0)
    const dataHash = ccc.hashCkb(bytes).toLowerCase()
    resolvedDeps.push({
      out_point: outPoint,
      dep_type: depType,
      via_dep_group: viaDepGroup,
      data_hash: dataHash,
      data_bytes: bytes.length,
      type_hash: type ? scriptHash(type) : null,
      type,
      lock,
      lock_details: lock ? assessCodeCellLock(lock, network) : null,
      published_binary: matchPublishedBinary(dataHash),
    })
  }

  const depSlice = rawCellDeps.slice(0, TX_MAX_DEPS)
  const inputTxHashes: string[] = []
  const seenInputHashes = new Set<string>()
  for (const inp of rawInputs) {
    const h = inp?.previous_output?.tx_hash?.toLowerCase()
    if (!h || h === `0x${'0'.repeat(64)}` || seenInputHashes.has(h)) continue
    seenInputHashes.add(h)
    inputTxHashes.push(h)
  }
  const truncatedInputs = inputTxHashes.length > TX_MAX_INPUT_TXS

  // Wave 1: fetch all cell_deps transactions and input previous transactions concurrently
  await Promise.all([
    ...depSlice
      .map((d) => d?.out_point?.tx_hash)
      .filter((h): h is string => typeof h === 'string')
      .map((h) => fetchAnyTx(h).catch(() => null)),
    ...inputTxHashes.slice(0, TX_MAX_INPUT_TXS).map((h) => fetchAnyTx(h).catch(() => null)),
  ])

  // Wave 2: unpack dep_group cells and fetch all inner code dep transactions concurrently
  const depGroupInnerHashes: string[] = []
  for (const dep of depSlice) {
    const op = dep?.out_point
    if (!op?.tx_hash || dep.dep_type !== 'dep_group') continue
    const depTx = await fetchAnyTx(op.tx_hash)
    const idx = Number(BigInt(op.index ?? '0x0'))
    const depData = depTx?.transaction?.outputs_data?.[idx]
    if (typeof depData === 'string') {
      for (const inner of unpackDepGroupOutPoints(depData).slice(0, 16)) {
        depGroupInnerHashes.push(inner.tx_hash)
      }
    }
  }
  await Promise.all(depGroupInnerHashes.map((h) => fetchAnyTx(h).catch(() => null)))

  for (const dep of depSlice) {
    const op = dep?.out_point
    if (!op?.tx_hash) continue
    const depTx = await fetchAnyTx(op.tx_hash)
    if (!depTx?.transaction) continue
    const idx = Number(BigInt(op.index ?? '0x0'))
    const depOut = depTx.transaction.outputs?.[idx]
    const depData = depTx.transaction.outputs_data?.[idx]

    if (dep.dep_type === 'dep_group' && typeof depData === 'string') {
      const innerOps = unpackDepGroupOutPoints(depData)
      if (innerOps.length > 16) truncatedDeps = true
      for (const inner of innerOps.slice(0, 16)) {
        if (resolvedDeps.length >= TX_MAX_DEPS) { truncatedDeps = true; break }
        const innerTx = await fetchAnyTx(inner.tx_hash)
        const innerIdx = Number(BigInt(inner.index))
        pushCodeDep(innerTx?.transaction?.outputs?.[innerIdx], innerTx?.transaction?.outputs_data?.[innerIdx], inner, 'code', op)
      }
      continue
    }

    if (resolvedDeps.length >= TX_MAX_DEPS) { truncatedDeps = true; break }
    pushCodeDep(depOut, depData, op, String(dep.dep_type ?? 'code'), null)
  }

  const depByTypeHash = new Map<string, Json>()
  const depByDataHash = new Map<string, Json>()
  for (const d of resolvedDeps) {
    if (d.type_hash && !depByTypeHash.has(d.type_hash)) depByTypeHash.set(d.type_hash, d)
    if (d.data_hash && !depByDataHash.has(d.data_hash)) depByDataHash.set(d.data_hash, d)
  }

  type TxScriptRole = 'output-lock' | 'output-type' | 'input-lock' | 'input-type'
  const grouped = new Map<string, {
    role: TxScriptRole
    script: Script
    cell_count: number
    capacity_shannons: string
    known_script: ReturnType<typeof lookupKnownScript>
    vm_info: ReturnType<typeof describeVmReference>
    lock_details: ReturnType<typeof assessCodeCellLock> | null
    matched_code_cell: {
      out_point: Json
      data_hash: string
      data_bytes: number
      lock_details: ReturnType<typeof assessCodeCellLock> | null
      published_binary: ReturnType<typeof matchPublishedBinary>
    } | null
  }>()

  const recordScript = (role: TxScriptRole, rawScript: Json | null | undefined, capacityHex: string | undefined, relatedWitnesses: string[]) => {
    const script = toScript(rawScript ?? null)
    if (!script) return
    const key = `${role}:${scriptKey(script)}`
    const existing = grouped.get(key)
    const cap = capacityHex ? BigInt(capacityHex) : 0n
    if (existing) {
      existing.cell_count++
      existing.capacity_shannons = (BigInt(existing.capacity_shannons) + cap).toString()
      return
    }
    const isLock = role === 'output-lock' || role === 'input-lock'
    const matchedDep = script.hash_type === 'type'
      ? depByTypeHash.get(script.code_hash)
      : depByDataHash.get(script.code_hash)
    grouped.set(key, {
      role,
      script,
      cell_count: 1,
      capacity_shannons: cap.toString(),
      known_script: lookupKnownScript(script, network),
      vm_info: describeVmReference(script.hash_type),
      lock_details: isLock ? assessCodeCellLock(script, network, relatedWitnesses) : null,
      matched_code_cell: matchedDep
        ? {
            out_point: matchedDep.out_point,
            data_hash: matchedDep.data_hash,
            data_bytes: matchedDep.data_bytes,
            lock_details: matchedDep.lock_details,
            published_binary: matchedDep.published_binary,
          }
        : null,
    })
  }

  for (const out of rawOutputs) {
    recordScript('output-lock', out?.lock, out?.capacity, [])
    recordScript('output-type', out?.type, out?.capacity, [])
  }

  for (const [idx, inp] of rawInputs.entries()) {
    const prev = inp?.previous_output
    if (!prev?.tx_hash) continue
    const prevTx = await txCache.get(prev.tx_hash.toLowerCase())?.catch(() => null)
    const prevOut = prevTx?.transaction?.outputs?.[Number(BigInt(prev.index ?? '0x0'))]
    if (!prevOut) continue
    const relW = typeof witnesses[idx] === 'string' && witnesses[idx].length > 10 ? [witnesses[idx]] : []
    recordScript('input-lock', prevOut.lock, prevOut.capacity, relW)
    recordScript('input-type', prevOut.type, prevOut.capacity, relW)
  }

  return {
    kind: 'transaction' as const,
    network,
    tx_hash: txHash,
    tx_status: String(root.tx_status?.status ?? 'unknown'),
    block_number: root.tx_status?.block_number ?? null,
    block_hash: root.tx_status?.block_hash ?? null,
    input_count: rawInputs.length,
    output_count: rawOutputs.length,
    cell_dep_count: rawCellDeps.length,
    truncated_inputs: truncatedInputs,
    truncated_deps: truncatedDeps,
    code_deps: resolvedDeps,
    scripts: [...grouped.values()],
  }
}
