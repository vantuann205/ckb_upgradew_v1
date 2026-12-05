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
