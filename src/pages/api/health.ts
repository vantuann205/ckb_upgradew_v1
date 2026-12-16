import type { APIRoute } from 'astro'
import { InspectError, providerHealth, type Network } from '../../server/ckb-inspector'

export const prerender = false

const HEALTH_CACHE_MS = 15_000
const healthCache = new Map<Network, { expires: number; value: Awaited<ReturnType<typeof providerHealth>> }>()
const healthInflight = new Map<Network, Promise<Awaited<ReturnType<typeof providerHealth>>>>()

async function cachedHealth(network: Network) {
  const now = Date.now()
  const hit = healthCache.get(network)
  if (hit && hit.expires > now) return hit.value

  const pending = healthInflight.get(network)
  if (pending) return pending

  const work = providerHealth(network)
    .then((value) => {
      healthCache.set(network, { expires: Date.now() + HEALTH_CACHE_MS, value })
      return value
    })
    .finally(() => {
      healthInflight.delete(network)
    })

  healthInflight.set(network, work)
  return work
}

export const GET: APIRoute = async ({ url }) => {
  try {
    const network = url.searchParams.get('network')
    if (network !== 'mainnet' && network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
    const data = await cachedHealth(network)
    return Response.json(data, { headers: { 'cache-control': 'public, max-age=15, s-maxage=15' } })
  } catch (error) {
    const status = error instanceof InspectError ? error.status : 502
    return Response.json({ error: error instanceof InspectError ? error.message : 'Health lookup failed.' }, { status })
  }
}
