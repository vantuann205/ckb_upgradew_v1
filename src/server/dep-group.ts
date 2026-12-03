import { ccc } from '@ckb-ccc/ccc'

export type RawOutPoint = {
  tx_hash: string
  index: string
}

const MAX_DEP_GROUP_ITEMS = 64

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24)
  ) >>> 0
}

/**
 * Unpack a CKB `dep_group` cell data payload encoded as Molecule FixVec<OutPoint>
 * (4-byte uint32 LE item count followed by N 36-byte [tx_hash(32B), index(uint32 LE)] records).
 */
export function unpackDepGroupOutPoints(dataHex: string): RawOutPoint[] {
  if (typeof dataHex !== 'string' || !/^0x(?:[\da-fA-F]{2})*$/.test(dataHex)) return []
  const bytes = ccc.bytesFrom(dataHex)
  if (bytes.length < 4) return []

  const count = readUint32LE(bytes, 0)
  if (count === 0 || count > MAX_DEP_GROUP_ITEMS) return []
  if (bytes.length !== 4 + count * 36) return []

  const outPoints: RawOutPoint[] = []
  for (let i = 0; i < count; i++) {
    const start = 4 + i * 36
    const txHash = ccc.hexFrom(bytes.subarray(start, start + 32)).toLowerCase()
    const index = readUint32LE(bytes, start + 32)
    outPoints.push({ tx_hash: txHash, index: `0x${index.toString(16)}` })
  }
  return outPoints
}
