import type { HashType } from './vm-semantics.ts'

export type KnownNetwork = 'mainnet' | 'testnet'
export type ScriptCategory =
  | 'system-lock'
  | 'wallet-lock'
  | 'fungible-token'
  | 'digital-object'
  | 'dao'
  | 'utility-lock'
  | 'vm'

export type TypeIdRef = {
  code_hash: string
  hash_type: HashType
  args: string
}

export type KnownDeployment = {
  code_hash: string
  hash_type: HashType
  type_id_script?: TypeIdRef
  known_out_point?: { tx_hash: string; index: number }
}

export type KnownScriptEntry = {
  id: string
  label: string
  category: ScriptCategory
  is_standard: boolean
  caution?: 'open-lock'
  summary_en: string
  summary_vi: string
  deployments: Partial<Record<KnownNetwork, KnownDeployment>>
}

export type KnownScriptMatch = {
  id: string
  label: string
  category: ScriptCategory
  is_standard: boolean
  caution?: 'open-lock'
  summary_en: string
  summary_vi: string
  type_id_script: TypeIdRef | null
  known_out_point: { tx_hash: string; index: number } | null
}

const TYPE_ID_CODE_HASH = '0x00000000000000000000000000000000000000000000000000545950455f4944'

export const CORE_SYSTEM_SCRIPTS: KnownScriptEntry[] = [
  {
    id: 'Secp256k1Blake160',
    label: 'Secp256k1',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Standard Nervos CKB single-signature secp256k1-blake160 lock.',
    summary_vi: 'Lock chữ ký đơn chuẩn secp256k1-blake160 của Nervos CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'Secp256k1Multisig',
    label: 'Multisig',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Standard Nervos CKB M-of-N multisig lock with optional 8-byte since timelock.',
    summary_vi: 'Lock đa chữ ký chuẩn M-of-N của Nervos CKB (có thể kèm timelock 8 byte).',
    deployments: {
      mainnet: {
        code_hash: '0x5c5069eb0857efc65e1bca0c07df34c31663b3622fd3876c876320fc9634e2a8',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x5c5069eb0857efc65e1bca0c07df34c31663b3622fd3876c876320fc9634e2a8',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'Secp256k1MultisigV2Beta',
    label: 'Multisig V2 Beta',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Updated CKB secp256k1 multisig lock (V2 Beta deployment).',
    summary_vi: 'Lock đa chữ ký secp256k1 cập nhật (bản V2 Beta).',
    deployments: {
      mainnet: {
        code_hash: '0xd1a9f877aed3f5e07cb9c52b61ab96d06f250ae6883cc7f0a2423db0976fc821',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x765b3ed6ae264b335d07e73ac332bf2c0f38f8d3340ed521cb447b4c42dd5f09',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'Secp256k1MultisigV2',
    label: 'Multisig V2',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Fixed data1 CKB secp256k1 multisig V2 lock with enhanced since handling.',
    summary_vi: 'Lock đa chữ ký secp256k1 V2 cố định (data1), cải tiến xử lý timelock.',
    deployments: {
      mainnet: {
        code_hash: '0x36c971b8d41fbd94aabca77dc75e826729ac98447b46f91e00796155dddb0d29',
        hash_type: 'data1',
      },
      testnet: {
        code_hash: '0x36c971b8d41fbd94aabca77dc75e826729ac98447b46f91e00796155dddb0d29',
        hash_type: 'data1',
      },
    },
  },
  {
    id: 'AnyoneCanPay',
    label: 'AnyoneCanPay',
    category: 'system-lock',
    is_standard: true,
    summary_en: 'Standard Anyone-Can-Pay lock permitting minimum-threshold top-ups without owner signature.',
    summary_vi: 'Lock Anyone-Can-Pay chuẩn cho phép người gửi nạp thêm tiền mà không cần chữ ký người nhận.',
    deployments: {
      mainnet: {
        code_hash: '0xd369597ff47f29fbc0d47d2e3775370d1250b85140c670e4718af712983a2354',
        hash_type: 'type',
      },
      testnet: {
        code_hash: '0x3419a1c09eb2567f6552ee7a8ecffd64155cffe0f1796e6e61ec088d740c1356',
        hash_type: 'type',
      },
    },
  },
  {
    id: 'NervosDao',
    label: 'Nervos DAO',
    category: 'dao',
    is_standard: true,
    summary_en: 'Official Nervos DAO protocol type script for CKB inflation-shielded deposits.',
    summary_vi: 'Type script giao thức Nervos DAO chính thức cho gửi tiết kiệm CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x82d76d1b75fe2fd9a27dfbaa65a039221a380d76c926f378d3f81cf3e7e13f2e',
        hash_type: 'type',
        known_out_point: { tx_hash: '0xe2fb199810d49a4d8beec56718ba2593b665db9d52299a0f9e6e75416d73ff5c', index: 2 },
      },
      testnet: {
        code_hash: '0x82d76d1b75fe2fd9a27dfbaa65a039221a380d76c926f378d3f81cf3e7e13f2e',
        hash_type: 'type',
        known_out_point: { tx_hash: '0x8f8c79eb6671709633fe6a46de93c0fedc9c1b8a6527a18d3983879542635c9f', index: 2 },
      },
    },
  },
  {
    id: 'TypeId',
    label: 'Type ID',
    category: 'vm',
    is_standard: true,
    summary_en: 'Built-in CKB Type ID consensus script enforcing unique singleton identity across upgrades.',
    summary_vi: 'Script Type ID tích hợp trong đồng thuận CKB đảm bảo định danh duy nhất khi nâng cấp.',
    deployments: {
      mainnet: { code_hash: TYPE_ID_CODE_HASH, hash_type: 'type' },
      testnet: { code_hash: TYPE_ID_CODE_HASH, hash_type: 'type' },
    },
  },
]

export const WALLET_AND_UTILITY_SCRIPTS: KnownScriptEntry[] = [
  {
    id: 'OmniLock',
    label: 'OmniLock',
    category: 'wallet-lock',
    is_standard: true,
    summary_en: 'Cross-chain OmniLock supporting secp256k1, EVM, Bitcoin, multisig, and admin modes.',
    summary_vi: 'Lock đa chuỗi OmniLock hỗ trợ secp256k1, EVM, Bitcoin, đa chữ ký và admin mode.',
    deployments: {
      mainnet: {
        code_hash: '0x9b819793a64463aed77c615d6cb226eea5487ccfc0783043a587254cda2b6f26',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x855508fe0f0ca25b935b070452ecaee48f6c9f1d66cd15f046616b99e948236a',
        },
        known_out_point: { tx_hash: '0xc76edf469816aa22f416503c38d0b533d2a018e253e379f134c3985b3472c842', index: 0 },
      },
      testnet: {
        code_hash: '0xf329effd1c475a2978453c8600e1eaf0bc2087ee093c3ee64cc96ec6847752cb',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x761f51fc9cd6a504c32c6ae64b3746594d1af27629b427c5ccf6c9a725a89144',
        },
        known_out_point: { tx_hash: '0xec18bf0d857c981c3d1f4e17999b9b90c484b303378e94de1a57b0872f5d4602', index: 0 },
      },
    },
  },
  {
    id: 'JoyId',
    label: 'JoyID',
    category: 'wallet-lock',
    is_standard: true,
    summary_en: 'JoyID WebAuthn / Passkey smart-contract lock script.',
    summary_vi: 'Lock ví thông minh JoyID dùng Passkey / WebAuthn.',
    deployments: {
      mainnet: {
        code_hash: '0xd00c84f0ec8fd441c38bc3f87a371f547190f2fcff88e642bc5bf54b9e318323',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x2d1f2d4d1514ccc3bb4f04f5437a5ae30d00636ee57cedd2c70ab3ea75b62adc',
        },
        known_out_point: { tx_hash: '0x8a605a4402cadda69fa64fd25cbbd74058e3eb86a7a72aee3d25df278564d31b', index: 0 },
      },
      testnet: {
        code_hash: '0xd23761b364210735c19c60561d213fb3beae2fd6172743719eff6920e020baac',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x1c9fc299ba0570d077b4d7fb9acff1ccc0de69d369942d82678bae937c44ec30',
        },
        known_out_point: { tx_hash: '0x4a596d31dc35e88fb1591debbf680b04a44b4a434e3a94453c21ea8950ffb4d9', index: 0 },
      },
    },
  },
  {
    id: 'PWLock',
    label: 'PWLock',
    category: 'wallet-lock',
    is_standard: true,
    summary_en: 'Portal Wallet / EVM-compatible Ethereum signature lock script.',
    summary_vi: 'Lock Portal Wallet tương thích chữ ký ví EVM.',
    deployments: {
      mainnet: {
        code_hash: '0xbf43c3602455798c1a61a596e0d95278864c552fafe231c063b3fabf97a8febc',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x42ade2f25eb938b5dbfd3d8f07b8b07aa593d848e7ff14bdfbbea5aeb6175261',
        },
        known_out_point: { tx_hash: '0x1d60cb8f4666e039f418ea94730b1a8c5aa0bf2f7781474406387462924d15d4', index: 0 },
      },
      testnet: {
        code_hash: '0x58c5f491aba6d61678b7cf7edf4910b1f5e00ec0cde2f42e0abb4fd9aff25a63',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0xf6d90bfe3041d0fd7e01c45770241697f5f837974bd6ae1672a7ec0f9f523268',
        },
        known_out_point: { tx_hash: '0x57a62003daeab9d54aa29b944fc3b451213a5ebdf2e232216a3cfed0dde61b38', index: 0 },
      },
    },
  },
  {
    id: 'NostrLock',
    label: 'NostrLock',
    category: 'wallet-lock',
    is_standard: true,
    summary_en: 'Nostr Schnorr event-signature lock script on CKB.',
    summary_vi: 'Lock xác thực chữ ký sự kiện Nostr trên CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x641a89ad2f77721b803cd50d01351c1f308444072d5fa20088567196c0574c68',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0xfad8cb75eb0bb01718e2336002064568bc05887af107f74ed5dd501829e192f8',
        },
        known_out_point: { tx_hash: '0x99b116dd1e4f1fa903b70112ae672c18bb34241d3d03a9ad555cd2a611be7327', index: 0 },
      },
      testnet: {
        code_hash: '0x6ae5ee0cb887b2df5a9a18137315b9bdc55be8d52637b2de0624092d5f0c91d5',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x8dc56c6f35f0c535e23ded1629b1f20535477a1b43e59f14617d11e32c50e0aa',
        },
        known_out_point: { tx_hash: '0xa2a434dcdbe280b9ed75bb7d6c7d68186a842456aba0fc506657dc5ed7c01d68', index: 0 },
      },
    },
  },
  {
    id: 'AlwaysSuccess',
    label: 'AlwaysSuccess',
    category: 'utility-lock',
    is_standard: false,
    caution: 'open-lock',
    summary_en: 'Open lock script that always succeeds without signature verification. Anyone can spend.',
    summary_vi: 'Lock luôn thành công không kiểm tra chữ ký. Bất kỳ ai cũng có thể chi tiêu cell.',
    deployments: {
      mainnet: {
        code_hash: '0x3b521cc4b552f109d092d8cc468a8048acb53c5952dbe769d2b2f9cf6e47f7f1',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0x10d63a996157d32c01078058000052674ca58d15f921bec7f1dcdac2160eb66b', index: 0 },
      },
      testnet: {
        code_hash: '0x3b521cc4b552f109d092d8cc468a8048acb53c5952dbe769d2b2f9cf6e47f7f1',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0xb4f171c9c9caf7401f54a8e56225ae21d95032150a87a4678eac3f66a3137b93', index: 0 },
      },
    },
  },
  {
    id: 'TypeBurnLock',
    label: 'TypeBurnLock',
    category: 'utility-lock',
    is_standard: true,
    summary_en: 'Utility lock that allows spending only when the referenced Type Script is burned.',
    summary_vi: 'Lock tiện ích chỉ cho chi tiêu khi đốt Type Script được tham chiếu.',
    deployments: {
      mainnet: {
        code_hash: '0xff78bae0abf17d7a404c0be0f9ad9c9185b3f88dcc60403453d5ba8e1f22f53a',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0x10d63a996157d32c01078058000052674ca58d15f921bec7f1dcdac2160eb66b', index: 5 },
      },
      testnet: {
        code_hash: '0xff78bae0abf17d7a404c0be0f9ad9c9185b3f88dcc60403453d5ba8e1f22f53a',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0xb4f171c9c9caf7401f54a8e56225ae21d95032150a87a4678eac3f66a3137b93', index: 5 },
      },
    },
  },
  {
    id: 'TimeLock',
    label: 'TimeLock',
    category: 'utility-lock',
    is_standard: true,
    summary_en: 'Standard composable TimeLock utility script enforcing since constraints.',
    summary_vi: 'Script TimeLock chuẩn kiểm tra điều kiện thời gian since.',
    deployments: {
      mainnet: {
        code_hash: '0x6fac4b2e89360a1e692efcddcb3a28656d8446549fb83da6d896db8b714f4451',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0xb0ed754fb27d67fd8388c97fed914fb7998eceaa01f3e6f967e498de1ba0ac9b', index: 1 },
      },
      testnet: {
        code_hash: '0x6fac4b2e89360a1e692efcddcb3a28656d8446549fb83da6d896db8b714f4451',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0x1b4ffcad55ecd36ffb2715b6816b83da73851f1a24fe594f263c4f34dad90792', index: 1 },
      },
    },
  },
  {
    id: 'InputTypeProxyLock',
    label: 'InputTypeProxyLock',
    category: 'utility-lock',
    is_standard: true,
    summary_en: 'Proxy lock satisfied when an input cell uses the Type Script matching args.',
    summary_vi: 'Proxy lock ủy quyền cho input cell có Type Script khớp args.',
    deployments: {
      mainnet: { code_hash: '0x5123908965c711b0ffd8aec642f1ede329649bda1ebdca6bd24124d3796f768a', hash_type: 'data1' },
      testnet: { code_hash: '0x5123908965c711b0ffd8aec642f1ede329649bda1ebdca6bd24124d3796f768a', hash_type: 'data1' },
    },
  },
  {
    id: 'OutputTypeProxyLock',
    label: 'OutputTypeProxyLock',
    category: 'utility-lock',
    is_standard: true,
    summary_en: 'Proxy lock satisfied when an output cell uses the Type Script matching args.',
    summary_vi: 'Proxy lock ủy quyền cho output cell có Type Script khớp args.',
    deployments: {
      mainnet: { code_hash: '0x2df53b592db3ae3685b7787adcfef0332a611edb83ca3feca435809964c3aff2', hash_type: 'data1' },
      testnet: { code_hash: '0x2df53b592db3ae3685b7787adcfef0332a611edb83ca3feca435809964c3aff2', hash_type: 'data1' },
    },
  },
  {
    id: 'LockProxyLock',
    label: 'LockProxyLock',
    category: 'utility-lock',
    is_standard: true,
    summary_en: 'Proxy lock satisfied when another input cell uses the Lock Script matching args.',
    summary_vi: 'Proxy lock ủy quyền cho Lock Script của input cell khác khớp args.',
    deployments: {
      mainnet: { code_hash: '0x5d41e32e224c15f152b7e6529100ebeac83b162f5f692a5365774dad2c1a1d02', hash_type: 'data1' },
      testnet: { code_hash: '0x5d41e32e224c15f152b7e6529100ebeac83b162f5f692a5365774dad2c1a1d02', hash_type: 'data1' },
    },
  },
  {
    id: 'SingleUseLock',
    label: 'SingleUseLock',
    category: 'utility-lock',
    is_standard: true,
    summary_en: 'Single-use lock requiring the referenced OutPoint input to be consumed.',
    summary_vi: 'Lock dùng một lần yêu cầu tiêu thụ OutPoint đầu vào được chỉ định.',
    deployments: {
      mainnet: { code_hash: '0x8290467a512e5b9a6b816469b0edabba1f4ac474e28ffdd604c2a7c76446bbaf', hash_type: 'data1' },
      testnet: { code_hash: '0x8290467a512e5b9a6b816469b0edabba1f4ac474e28ffdd604c2a7c76446bbaf', hash_type: 'data1' },
    },
  },
]

export const KNOWN_SCRIPTS: KnownScriptEntry[] = [...CORE_SYSTEM_SCRIPTS, ...WALLET_AND_UTILITY_SCRIPTS]

/**
 * Look up a script against known CKB system and ecosystem scripts on the given network.
 */
export function lookupKnownScript(
  script: { code_hash: string; hash_type: HashType },
  network: KnownNetwork,
): KnownScriptMatch | null {
  const codeHash = script.code_hash.toLowerCase()
  for (const entry of KNOWN_SCRIPTS) {
    const dep = entry.deployments[network]
    if (!dep) continue
    if (dep.code_hash === codeHash && dep.hash_type === script.hash_type) {
      return {
        id: entry.id,
        label: entry.label,
        category: entry.category,
        is_standard: entry.is_standard,
        caution: entry.caution,
        summary_en: entry.summary_en,
        summary_vi: entry.summary_vi,
        type_id_script: dep.type_id_script ?? null,
        known_out_point: dep.known_out_point ?? null,
      }
    }
  }
  return null
}
