import { checkCkbScript, type CkbScript } from './upgrade-watch.ts'

export type Network = 'mainnet' | 'testnet'
export type WatchTag = 'review' | 'trusted-fixed' | 'upgradeable-evidence'
export type WatchSnapshot = {
  data_hash: string | null
  out_point: string | null
  lock_hash: string | null
  lock_label: string | null
  block_number: string | null
  version_count: number
  checked_at: string
}
export type SavedScript = {
  script: CkbScript
  network: Network
  tag: WatchTag
  note: string
  snapshot?: WatchSnapshot | null
}
export type SessionItem = { script: CkbScript; network: Network; at: string }

function normalizeSnapshot(raw: unknown): WatchSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const checkedAt = typeof r.checked_at === 'string' && r.checked_at ? r.checked_at.slice(0, 64) : null
  if (!checkedAt) return null
  return {
    data_hash: typeof r.data_hash === 'string' && /^0x[\da-fA-F]{64}$/.test(r.data_hash) ? r.data_hash.toLowerCase() : null,
    out_point: typeof r.out_point === 'string' ? r.out_point.slice(0, 96) : null,
    lock_hash: typeof r.lock_hash === 'string' && /^0x[\da-fA-F]{64}$/.test(r.lock_hash) ? r.lock_hash.toLowerCase() : null,
    lock_label: typeof r.lock_label === 'string' ? r.lock_label.slice(0, 80) : null,
    block_number: typeof r.block_number === 'string' ? r.block_number.slice(0, 32) : null,
    version_count: typeof r.version_count === 'number' && Number.isFinite(r.version_count) && r.version_count >= 0 ? Math.floor(r.version_count) : 0,
    checked_at: checkedAt,
  }
}

export function normalizeSaved(value: unknown): SavedScript[] {
  if (!Array.isArray(value)) throw new Error('The watchlist must be a JSON array.')
  if (value.length > 500) throw new Error('The watchlist is limited to 500 scripts.')
  const output: SavedScript[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') throw new Error('Every watchlist item must be an object.')
    const row = item as Record<string, unknown>
    const script = checkCkbScript(JSON.stringify(row.script ?? row)).script
    if (row.network !== 'mainnet' && row.network !== 'testnet') throw new Error('Watchlist network must be mainnet or testnet.')
    const tag: WatchTag = row.tag === 'trusted-fixed' || row.tag === 'upgradeable-evidence' ? row.tag : 'review'
    const note = typeof row.note === 'string' ? row.note.slice(0, 500) : ''
    const snapshot = normalizeSnapshot(row.snapshot)
    output.push(snapshot ? { script, network: row.network, tag, note, snapshot } : { script, network: row.network, tag, note })
  }
  return mergeSaved([], output)
}

export function mergeSaved(existing: SavedScript[], incoming: SavedScript[]): SavedScript[] {
  const map = new Map<string, SavedScript>()
  for (const item of existing) map.set(`${item.network}:${JSON.stringify(item.script)}`, item)
  for (const item of incoming) {
    const key = `${item.network}:${JSON.stringify(item.script)}`
    const prev = map.get(key)
    const snapshot = item.snapshot ?? prev?.snapshot ?? null
    map.set(key, snapshot ? { ...item, snapshot } : { script: item.script, network: item.network, tag: item.tag, note: item.note })
  }
  return [...map.values()].slice(0, 500)
}

export function shareUrl(script: CkbScript, network: Network, origin: string): string {
  const json = JSON.stringify(checkCkbScript(JSON.stringify(script)).script)
  const bytes = new TextEncoder().encode(json)
  const encoded = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const url = new URL(origin)
  url.searchParams.set('network', network)
  url.searchParams.set('script', encoded)
  return url.toString()
}

export function parseShare(url: string): { script: CkbScript; network: Network } | null {
  const parsed = new URL(url)
  const encoded = parsed.searchParams.get('script')
  if (!encoded) return null
  if (encoded.length > 12_000 || !/^[\w-]+$/.test(encoded)) throw new Error('Invalid shared script link.')
  const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  const script = checkCkbScript(new TextDecoder().decode(bytes)).script
  const network = parsed.searchParams.get('network')
  if (network !== 'mainnet' && network !== 'testnet') throw new Error('Invalid network in shared link.')
  return { script, network }
}

export type SnapshotDiffKind = 'unverified' | 'unchanged' | 'code-upgraded' | 'authority-changed' | 'cell-moved'

export type SnapshotDiff = {
  kind: SnapshotDiffKind
  label_en: string
  label_vi: string
  summary_en: string
  summary_vi: string
}

/**
 * Extract a deterministic WatchSnapshot from an analyzeScript API payload.
 */
export function extractSnapshot(report: unknown, now = new Date().toISOString()): WatchSnapshot | null {
  if (!report || typeof report !== 'object') return null
  const r = report as Record<string, any>
  if (r.kind !== 'script') return null

  const fixedDataHash = r.reference === 'fixed' && typeof r.script?.code_hash === 'string'
    ? String(r.script.code_hash).toLowerCase()
    : null
  const dataHash = typeof r.current_data_hash === 'string'
    ? r.current_data_hash.toLowerCase()
    : fixedDataHash
  const outPoint = r.code_cell?.out_point?.tx_hash
    ? `${String(r.code_cell.out_point.tx_hash).toLowerCase()}:${Number(BigInt(r.code_cell.out_point.index ?? '0x0'))}`
    : null
  const lockHash = typeof r.code_cell?.lock_hash === 'string' ? r.code_cell.lock_hash.toLowerCase() : null
  const lockLabel = typeof r.code_cell?.lock_details?.label === 'string' ? r.code_cell.lock_details.label : null
  const blockNumber = typeof r.search?.block_number === 'string'
    ? r.search.block_number
    : typeof r.code_cell?.block_number === 'string'
      ? r.code_cell.block_number
      : null
  const versionCount = Array.isArray(r.history?.versions) ? r.history.versions.length : 0

  return {
    data_hash: dataHash,
    out_point: outPoint,
    lock_hash: lockHash,
    lock_label: lockLabel,
    block_number: blockNumber,
    version_count: versionCount,
    checked_at: now,
  }
}

/**
 * Compare a previously pinned WatchSnapshot with a freshly fetched snapshot.
 */
export function diffSnapshots(previous: WatchSnapshot | null | undefined, current: WatchSnapshot | null | undefined): SnapshotDiff {
  if (!previous || !current) {
    return {
      kind: 'unverified',
      label_en: 'No baseline',
      label_vi: 'Chưa có mốc',
      summary_en: 'No prior pinned snapshot exists for comparison yet.',
      summary_vi: 'Chưa có snapshot đã ghim trước đó để đối chiếu.',
    }
  }

  if (previous.data_hash && current.data_hash && previous.data_hash !== current.data_hash) {
    return {
      kind: 'code-upgraded',
      label_en: 'Code upgraded!',
      label_vi: 'Code đã nâng cấp!',
      summary_en: `Code binary data_hash changed from ${previous.data_hash.slice(0, 12)}… to ${current.data_hash.slice(0, 12)}….`,
      summary_vi: `Mã nhị phân data_hash đã đổi từ ${previous.data_hash.slice(0, 12)}… sang ${current.data_hash.slice(0, 12)}….`,
    }
  }

  if (previous.lock_hash && current.lock_hash && previous.lock_hash !== current.lock_hash) {
    return {
      kind: 'authority-changed',
      label_en: 'Authority changed!',
      label_vi: 'Quyền lock đã đổi!',
      summary_en: `Code cell lock changed (${previous.lock_label ?? 'previous lock'} → ${current.lock_label ?? 'new lock'}).`,
      summary_vi: `Lock quản trị code cell đã đổi (${previous.lock_label ?? 'lock cũ'} → ${current.lock_label ?? 'lock mới'}).`,
    }
  }

  if (previous.out_point && current.out_point && previous.out_point !== current.out_point) {
    return {
      kind: 'cell-moved',
      label_en: 'Cell moved (same code)',
      label_vi: 'Đổi cell (cùng code)',
      summary_en: 'Code cell moved to a new outPoint while data_hash and lock stayed identical.',
      summary_vi: 'Code cell đã chuyển sang outPoint mới nhưng data_hash và lock vẫn giữ nguyên.',
    }
  }

  return {
    kind: 'unchanged',
    label_en: 'No change',
    label_vi: 'Không đổi',
    summary_en: current.block_number
      ? `Matches pinned snapshot as of block ${current.block_number}.`
      : 'Matches pinned snapshot.',
    summary_vi: current.block_number
      ? `Khớp snapshot đã ghim tại block ${current.block_number}.`
      : 'Khớp snapshot đã ghim.',
  }
}
