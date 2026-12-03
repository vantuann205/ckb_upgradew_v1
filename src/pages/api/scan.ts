import type { APIRoute } from 'astro'
import { InspectError, scanAddress } from '../../server/ckb-inspector'
import { cachedLookup, guardRequest, requestIdentity } from '../../server/request-guard'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.text()
    if (body.length > 16_384) throw new InspectError('Request is too large.', 413)
    const payload = JSON.parse(body)
    guardRequest(`scan:${requestIdentity(request)}`, Date.now(), 60)
    if (payload.network !== 'mainnet' && payload.network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
    if (typeof payload.address !== 'string' || payload.address.length > 200) throw new InspectError('Enter a valid CKB address.')
    const address = payload.address.trim()
    return Response.json(await cachedLookup(`scan:${payload.network}:${address}`, () => scanAddress({ network: payload.network, address })))
  } catch (error) {
    const status = error instanceof InspectError ? error.status : error instanceof SyntaxError ? 400 : 502
    const message = error instanceof InspectError ? error.message : error instanceof SyntaxError ? 'The scan request must be valid JSON.' : 'The scan could not be completed.'
    return Response.json({ error: message }, { status })
  }
}
