import { KNOWN_SCRIPTS } from './known-scripts.ts'

export type BinaryMatch = {
  matched: boolean
  release_label: string | null
  category: string | null
  note_en: string
  note_vi: string
}

const PUBLISHED_BINARIES = new Map<string, { label: string; category: string }>()

for (const entry of KNOWN_SCRIPTS) {
  for (const dep of Object.values(entry.deployments)) {
    if (!dep) continue
    if (dep.hash_type === 'data' || dep.hash_type === 'data1' || dep.hash_type === 'data2') {
      PUBLISHED_BINARIES.set(dep.code_hash.toLowerCase(), {
        label: `${entry.label} (${dep.hash_type})`,
        category: entry.category,
      })
    }
  }
}

/**
 * Check whether an observed binary data_hash matches a published ecosystem binary hash.
 * Reports factual release matching only; does not certify security.
 */
export function matchPublishedBinary(dataHash: string | null | undefined): BinaryMatch {
  if (!dataHash || !/^0x[\da-fA-F]{64}$/.test(dataHash)) {
    return {
      matched: false,
      release_label: null,
      category: null,
      note_en: 'No binary data hash available to compare against published releases.',
      note_vi: 'Không có mã băm nhị phân để đối chiếu với bản phát hành công khai.',
    }
  }
  const hit = PUBLISHED_BINARIES.get(dataHash.toLowerCase())
  if (hit) {
    return {
      matched: true,
      release_label: hit.label,
      category: hit.category,
      note_en: `Matches published ${hit.label} binary hash in the CCC ecosystem catalog (provenance match, not a security audit).`,
      note_vi: `Khớp mã băm nhị phân công khai ${hit.label} trong danh mục CCC (đối chiếu nguồn, không thay thế kiểm toán bảo mật).`,
    }
  }
  return {
    matched: false,
    release_label: null,
    category: null,
    note_en: 'Does not match a built-in published binary hash in this catalog. Inspect source builds separately.',
    note_vi: 'Chưa khớp mã băm nhị phân chuẩn trong danh mục tích hợp. Hãy kiểm tra bản build mã nguồn riêng.',
  }
}
