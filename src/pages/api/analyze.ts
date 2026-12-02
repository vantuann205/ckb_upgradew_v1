import type { APIRoute } from 'astro'
import { analyzeScript, InspectError, parseScript } from '../../server/ckb-inspector'
import { cachedLookup, guardRequest, requestIdentity } from '../../server/request-guard'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.text()
    if (body.length > 16_384) throw new InspectError('Request is too large.', 413)
    const payload = JSON.parse(body)
    guardRequest(`analyze:${requestIdentity(request)}`)
    const script = parseScript(payload.script)
    if (payload.network !== 'mainnet' && payload.network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
    const key = `analyze:${payload.network}:${JSON.stringify(script)}`
    return Response.json(await cachedLookup(key, () => analyzeScript({ network: payload.network, script })))
  } catch (error) {
    const status = error instanceof InspectError ? error.status : error instanceof SyntaxError ? 400 : 502
    const message = error instanceof InspectError ? error.message : error instanceof SyntaxError ? 'The analysis request must be valid JSON.' : 'The analysis could not be completed.'
    return Response.json({ error: message }, { status })
  }
}
