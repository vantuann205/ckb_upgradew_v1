import { InspectError } from './ckb-inspector.ts'

const WINDOW_MS = 60_000
const LIMIT = 30
const CACHE_MS = 60_000
const MAX_ENTRIES = 500
const requests = new Map<string, { count: number; reset: number }>()
const cache = new Map<string, { expires: number; value: unknown }>()
const inflight = new Map<string, Promise<unknown>>()

export function guardRequest(key: string, now = Date.now(), limit = LIMIT) {
  for (const [id, entry] of requests) if (entry.reset <= now) requests.delete(id)
  const entry = requests.get(key)
  if (entry && entry.count >= limit) throw new InspectError('Too many lookups. Try again in a minute.', 429)
  requests.set(key, entry ? { ...entry, count: entry.count + 1 } : { count: 1, reset: now + WINDOW_MS })
  if (requests.size > MAX_ENTRIES) requests.delete(requests.keys().next().value!)
}

export async function cachedLookup<T>(key: string, lookup: () => Promise<T>, now = Date.now()): Promise<T> {
  const hit = cache.get(key)
  if (hit && hit.expires > now) return hit.value as T
  if (hit) cache.delete(key)

  const pending = inflight.get(key)
  if (pending) return pending as Promise<T>

  const work = lookup()
    .then((value) => {
      cache.set(key, { expires: Date.now() + CACHE_MS, value })
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!)
      return value
    })
    .finally(() => {
      inflight.delete(key)
    })

  inflight.set(key, work)
  return work
}

export function requestIdentity(request: Request) {
  // Trust proxy headers when explicit env opt-in or Vercel/Railway edge proxy is active.
  const trustProxy = process.env.TRUST_PROXY_IP === 'true' || Boolean(process.env.RAILWAY_ENVIRONMENT) || Boolean(process.env.VERCEL)
  const ip = trustProxy
    ? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    : 'shared'
  return ip.slice(0, 100)
}
