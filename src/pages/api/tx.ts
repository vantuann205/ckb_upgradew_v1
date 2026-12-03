import type { APIRoute } from 'astro'
import { InspectError, inspectTransaction, parseTxHash } from '../../server/ckb-inspector'
import { cachedLookup, guardRequest, requestIdentity } from '../../server/request-guard'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.text()
    if (body.length > 16_384) throw new InspectError('Request is too large.', 413)
    const payload = JSON.parse(body)
    guardRequest(`tx:${requestIdentity(request)}`, Date.now(), 60)
    if (payload.network !== 'mainnet' && payload.network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
    const txHash = parseTxHash(payload.tx_hash)
    return Response.json(await cachedLookup(`tx:${payload.network}:${txHash}`, () => inspectTransaction({ network: payload.network, tx_hash: txHash })))
  } catch (error) {
    const status = error instanceof InspectError ? error.status : error instanceof SyntaxError ? 400 : 502
    const message = error instanceof InspectError ? error.message : error instanceof SyntaxError ? 'The transaction request must be valid JSON.' : 'The transaction lookup could not be completed.'
    return Response.json({ error: message }, { status })
  }
}
