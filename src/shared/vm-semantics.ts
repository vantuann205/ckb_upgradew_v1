export type HashType = 'data' | 'data1' | 'data2' | 'type'

export type VmReferenceInfo = {
  hash_type: HashType
  vm_version: string
  fixed: boolean
  summary_en: string
  summary_vi: string
  detail_en: string
  detail_vi: string
}

const VM_REFERENCE_MAP: Record<HashType, VmReferenceInfo> = {
  data: {
    hash_type: 'data',
    vm_version: 'CKB-VM v0',
    fixed: true,
    summary_en: 'Fixed binary data hash · CKB-VM v0 (legacy interpreter)',
    summary_vi: 'Data hash cố định · CKB-VM v0 (trình thông dịch thế hệ đầu)',
    detail_en: 'Executes the exact RISC-V binary matching code_hash under CKB-VM v0 (Lina). Cannot silently swap code.',
    detail_vi: 'Chạy đúng file nhị phân khớp code_hash trên CKB-VM v0 (Lina). Không thể âm thầm tráo code.',
  },
  data1: {
    hash_type: 'data1',
    vm_version: 'CKB-VM v1',
    fixed: true,
    summary_en: 'Fixed binary data hash · CKB-VM v1 (Mirana B-extension)',
    summary_vi: 'Data hash cố định · CKB-VM v1 (nâng cấp Mirana)',
    detail_en: 'Executes the exact RISC-V binary matching code_hash under CKB-VM v1 (Mirana hardfork). Immutable by hash.',
    detail_vi: 'Chạy đúng file nhị phân khớp code_hash trên CKB-VM v1 (hardfork Mirana). Bất biến theo mã băm.',
  },
  data2: {
    hash_type: 'data2',
    vm_version: 'CKB-VM v2',
    fixed: true,
    summary_en: 'Fixed binary data hash · CKB-VM v2 (Meepo spawn support)',
    summary_vi: 'Data hash cố định · CKB-VM v2 (Meepo, hỗ trợ spawn)',
    detail_en: 'Executes the exact RISC-V binary matching code_hash under CKB-VM v2 (Meepo hardfork with spawn syscalls).',
    detail_vi: 'Chạy đúng file nhị phân khớp code_hash trên CKB-VM v2 (hardfork Meepo, hỗ trợ spawn).',
  },
  type: {
    hash_type: 'type',
    vm_version: 'Current CKB-VM (type-resolved)',
    fixed: false,
    summary_en: 'Type-Script code reference · resolves live matching code cell on current CKB-VM',
    summary_vi: 'Tham chiếu Type Script · nạp từ code cell khớp trên CKB-VM hiện tại',
    detail_en: 'Resolves code from any dep cell whose Type Script hash equals code_hash. Upgradeability depends on the code cell lock and Type Script.',
    detail_vi: 'Nạp code từ cell có Type Script hash khớp code_hash. Khả năng nâng cấp phụ thuộc lock và Type Script của code cell.',
  },
}

/**
 * Describe CKB-VM version and mutability semantics for a Script hash_type.
 */
export function describeVmReference(hashType: HashType): VmReferenceInfo {
  return VM_REFERENCE_MAP[hashType]
}
