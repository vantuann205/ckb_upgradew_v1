import { ccc } from '@ckb-ccc/ccc'

export type VerifiedMultisigConfig = {
  verified: true
  version: number
  require_first_n: number
  threshold: number
  signers: number
  multisig_script_hash160: string
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24)
  ) >>> 0
}

/**
 * Extract the `lock` field bytes from a Molecule-encoded CKB WitnessArgs hex string.
 */
export function extractWitnessArgsLock(witnessHex: string): Uint8Array | null {
  if (typeof witnessHex !== 'string' || !/^0x(?:[\da-fA-F]{2})*$/.test(witnessHex)) return null
  const raw = ccc.bytesFrom(witnessHex)
  if (raw.length < 16) return null

  const totalSize = readUint32LE(raw, 0)
  if (totalSize !== raw.length) return null

  const off0 = readUint32LE(raw, 4)
  const off1 = readUint32LE(raw, 8)
  const off2 = readUint32LE(raw, 12)
  if (off0 < 16 || off0 > off1 || off1 > off2 || off2 > totalSize) return null
  if (off1 === off0) return null // lock field is None

  const lockField = raw.subarray(off0, off1)
  if (lockField.length < 4) return null
  const bytesLen = readUint32LE(lockField, 0)
  if (4 + bytesLen > lockField.length) return null
  return lockField.subarray(4, 4 + bytesLen)
}

/**
 * Verify and decode M-of-N multisig parameters from a WitnessArgs hex string
 * against the expected 20-byte blake160 multisig_script_hash in lock args.
 */
export function decodeMultisigFromWitness(
  witnessHex: string,
  expectedArgsPrefix20B: string,
): VerifiedMultisigConfig | null {
  const expected = expectedArgsPrefix20B.toLowerCase()
  if (!/^0x[\da-f]{40}$/.test(expected)) return null

  const lockBytes = extractWitnessArgsLock(witnessHex)
  if (!lockBytes || lockBytes.length < 4) return null

  const version = lockBytes[0]
  const requireFirstN = lockBytes[1]
  const threshold = lockBytes[2]
  const signers = lockBytes[3]

  if (version !== 0 || threshold < 1 || signers < threshold || requireFirstN > threshold) return null
  const configLen = 4 + 20 * signers
  if (lockBytes.length < configLen + 65 * threshold) return null

  const configBytes = lockBytes.subarray(0, configLen)
  const hash160 = ccc.hashCkb(configBytes).slice(0, 42).toLowerCase()
  if (hash160 !== expected) return null

  return {
    verified: true,
    version,
    require_first_n: requireFirstN,
    threshold,
    signers,
    multisig_script_hash160: hash160,
  }
}
