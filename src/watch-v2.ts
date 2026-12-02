import { checkCkbScript, type CkbScript } from './upgrade-watch.ts'

export type Network = 'mainnet' | 'testnet'
export type WatchTag = 'review' | 'trusted-fixed' | 'upgradeable-evidence'
export type SavedScript = { script: CkbScript; network: Network; tag: WatchTag; note: string }
export type SessionItem = { script: CkbScript; network: Network; at: string }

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
    output.push({ script, network: row.network, tag, note })
  }
  return mergeSaved([], output)
}

export function mergeSaved(existing: SavedScript[], incoming: SavedScript[]): SavedScript[] {
  const map = new Map<string, SavedScript>()
  for (const item of [...existing, ...incoming]) map.set(`${item.network}:${JSON.stringify(item.script)}`, item)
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
