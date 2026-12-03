import type { APIRoute } from 'astro'
import { analyzeScript, InspectError, parseScript, parseTxHash } from '../../server/ckb-inspector'
import { cachedLookup, guardRequest, requestIdentity } from '../../server/request-guard'

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.text()
    if (body.length > 16_384) throw new InspectError('Request is too large.', 413)
    const payload = JSON.parse(body)
    guardRequest(`analyze:${requestIdentity(request)}`, Date.now(), 60)
    const script = parseScript(payload.script)
    if (payload.network !== 'mainnet' && payload.network !== 'testnet') throw new InspectError('Choose mainnet or testnet.')
    const hintTxHash = typeof payload.hint_tx_hash === 'string' && payload.hint_tx_hash.trim() !== ''
      ? parseTxHash(payload.hint_tx_hash, 'Hint transaction hash')
      : null
    const key = `analyze:${payload.network}:${JSON.stringify(script)}:${hintTxHash ?? ''}`
    return Response.json(await cachedLookup(key, () => analyzeScript({ network: payload.network, script, hint_tx_hash: hintTxHash })))
  } catch (error) {
    const status = error instanceof InspectError ? error.status : error instanceof SyntaxError ? 400 : 502
    const message = error instanceof InspectError ? error.message : error instanceof SyntaxError ? 'The analysis request must be valid JSON.' : 'The analysis could not be completed.'
    return Response.json({ error: message }, { status })
  }
}
