import type { APIRoute } from 'astro'
import { InspectError, providerHealth } from '../../server/ckb-inspector'

export const prerender = false
export const GET: APIRoute = async ({ url }) => {
  try {
    const network = url.searchParams.get('network')
    if (network !== 'mainnet' && network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
    return Response.json(await providerHealth(network), { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    const status = error instanceof InspectError ? error.status : 502
    return Response.json({ error: error instanceof InspectError ? error.message : 'Health lookup failed.' }, { status })
  }
}
