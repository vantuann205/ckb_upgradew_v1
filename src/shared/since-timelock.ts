export type SinceTimelock = {
  raw_hex: string
  active: boolean
  mode: 'absolute' | 'relative'
  metric: 'block' | 'epoch' | 'timestamp' | 'reserved'
  value: string
  display_en: string
  display_vi: string
}

/**
 * Decode an 8-byte little-endian RFC-0017 `since` value from lock script args (bytes 20..28).
 */
export function decodeSinceHex(eightByteHex: string): SinceTimelock {
  const clean = eightByteHex.toLowerCase().replace(/^0x/, '')
  if (!/^[\da-f]{16}$/.test(clean)) {
    throw new Error('since timelock must be exactly 8 bytes (16 hex chars).')
  }

  let raw = 0n
  for (let i = 7; i >= 0; i--) {
    const byte = BigInt(parseInt(clean.slice(i * 2, i * 2 + 2), 16))
    raw = (raw << 8n) | byte
  }

  const rawHex = `0x${clean}`
  if (raw === 0n) {
    return {
      raw_hex: rawHex,
      active: false,
      mode: 'absolute',
      metric: 'block',
      value: '0',
      display_en: 'Zero timelock suffix (0x00…00): no active since delay.',
      display_vi: 'Hậu tố timelock bằng 0 (0x00…00): không có độ trễ since hoạt động.',
    }
  }

  const isRelative = (raw & (1n << 63n)) !== 0n
  const mode: SinceTimelock['mode'] = isRelative ? 'relative' : 'absolute'
  const metricBits = Number((raw >> 61n) & 0x3n)
  const payload = raw & ((1n << 56n) - 1n)
  const modeLabelEn = isRelative ? 'relative' : 'absolute'
  const modeLabelVi = isRelative ? 'tương đối' : 'tuyệt đối'

  if (metricBits === 0) {
    return {
      raw_hex: rawHex,
      active: true,
      mode,
      metric: 'block',
      value: payload.toString(),
      display_en: `Timelock (${modeLabelEn}): block ${payload.toString()}`,
      display_vi: `Timelock (${modeLabelVi}): block ${payload.toString()}`,
    }
  }

  if (metricBits === 1) {
    const length = Number((payload >> 40n) & 0xffffn)
    const index = Number((payload >> 24n) & 0xffffn)
    const epochNumber = Number(payload & 0xffffffn)
    const epochFrac = length > 0 ? `${epochNumber} (+${index}/${length})` : `${epochNumber}`
    return {
      raw_hex: rawHex,
      active: true,
      mode,
      metric: 'epoch',
      value: epochFrac,
      display_en: `Timelock (${modeLabelEn}): epoch ${epochFrac}`,
      display_vi: `Timelock (${modeLabelVi}): epoch ${epochFrac}`,
    }
  }

  if (metricBits === 2) {
    const secs = Number(payload)
    const formatted = !isRelative && Number.isSafeInteger(secs) && secs > 1_500_000_000 && secs < 4_000_000_000
      ? new Date(secs * 1000).toISOString().slice(0, 19) + 'Z'
      : `${payload.toString()}s`
    return {
      raw_hex: rawHex,
      active: true,
      mode,
      metric: 'timestamp',
      value: formatted,
      display_en: `Timelock (${modeLabelEn}): timestamp ${formatted}`,
      display_vi: `Timelock (${modeLabelVi}): mốc thời gian ${formatted}`,
    }
  }

  return {
    raw_hex: rawHex,
    active: true,
    mode,
    metric: 'reserved',
    value: payload.toString(),
    display_en: `Timelock (${modeLabelEn}, reserved metric): ${payload.toString()}`,
    display_vi: `Timelock (${modeLabelVi}, loại dự trữ): ${payload.toString()}`,
  }
}
