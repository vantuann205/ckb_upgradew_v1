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

export const ASSET_AND_DOB_SCRIPTS: KnownScriptEntry[] = [
  {
    id: 'XUdt',
    label: 'xUDT',
    category: 'fungible-token',
    is_standard: true,
    summary_en: 'Extensible User-Defined Token (xUDT) standard for fungible assets on CKB.',
    summary_vi: 'Chuẩn token mở rộng xUDT cho tài sản fungible trên CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x50bd8d6680b8b9cf98b73f3c08faf8b2a21914311954118ad6609be6e78a1b95',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0xc07844ce21b38e4b071dd0e1ee3b0e27afd8d7532491327f39b786343f558ab7', index: 0 },
      },
      testnet: {
        code_hash: '0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x44ec8b96663e06cc94c8c468a4d46d7d9af69eaf418f6390c9f11bb763dda0ae',
        },
        known_out_point: { tx_hash: '0xbf6fb538763efec2a70a6a3dcb7242787087e1030c4e7d86585bc63a9d337f5f', index: 0 },
      },
    },
  },
  {
    id: 'SUdt',
    label: 'sUDT',
    category: 'fungible-token',
    is_standard: true,
    summary_en: 'Simple User-Defined Token (sUDT) RFC-0025 fungible token type script.',
    summary_vi: 'Chuẩn token đơn giản sUDT (RFC-0025) trên CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x5e7a36a77e68eecc013dfa2fe6a23f3b6c344b04005808694ae6dd45eea4cfd5',
        hash_type: 'type',
        known_out_point: { tx_hash: '0xc7813f6a415144643970c2e88e0bb6ca6a8edc5dd7c1022746f628284a9936d5', index: 0 },
      },
      testnet: {
        code_hash: '0xc5e5dcf215925f7ef4dfaf5f4b4f105bc321c02776d6e7d52a1db3fcd9d011a4',
        hash_type: 'type',
        known_out_point: { tx_hash: '0xe12877ebd2c3c364dc46c5c992bcfaf4fee33fa13eebdf82c591fc9825aab769', index: 0 },
      },
    },
  },
  {
    id: 'SporeV2',
    label: 'Spore DOB',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Spore Protocol V2 Digital Object (DOB) immutable type script.',
    summary_vi: 'Type script chuẩn Spore Protocol V2 cho vật phẩm số (DOB).',
    deployments: {
      mainnet: {
        code_hash: '0x4a4dce1df3dffff7f8b2cd7dff7303df3b6150c9788cb75dcf6747247132b9f5',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0x96b198fb5ddbd1eed57ed667068f1f1e55d07907b4c0dbd38675a69ea1b69824', index: 0 },
      },
      testnet: {
        code_hash: '0x685a60219309029d01310311dba953d67029170ca4848a4ff638e57002130a0d',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0x5e8d2a517d50fd4bb4d01737a7952a1f1d35c8afc77240695bb569cd7d9d5a1f', index: 0 },
      },
    },
  },
  {
    id: 'SporeClusterV2',
    label: 'Spore Cluster',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Spore Protocol V2 Cluster collection type script.',
    summary_vi: 'Type script bộ sưu tập Cluster của Spore Protocol V2.',
    deployments: {
      mainnet: {
        code_hash: '0x7366a61534fa7c7e6225ecc0d828ea3b5366adec2b58206f2ee84995fe030075',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0xe464b7fb9311c5e2820e61c99afc615d6b98bdefbe318c34868c010cbd0dc938', index: 0 },
      },
      testnet: {
        code_hash: '0x0bbe768b519d8ea7b96d58f1182eb7e6ef96c541fbd9526975077ee09f049058',
        hash_type: 'data1',
        known_out_point: { tx_hash: '0xcebb174d6e300e26074aea2f5dbd7f694bb4fe3de52b6dfe205e54f90164510a', index: 0 },
      },
    },
  },
  {
    id: 'SporeDID',
    label: 'Spore DOB (Type)',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Spore Protocol Type-ID referenced DOB script.',
    summary_vi: 'Script Spore DOB tham chiếu qua Type ID.',
    deployments: {
      mainnet: {
        code_hash: '0xcfba73b58b6f30e70caed8a999748781b164ef9a1e218424a6fb55ebf641cb33',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x62312cd846659e188b05da11dc3f080b083c27371ea701d6026e11e713e0e3de',
        },
        known_out_point: { tx_hash: '0x37c80ba8124780920bc8fe06b49e3535b43ca339bb9a97fb462b16d575bfa9a6', index: 0 },
      },
      testnet: {
        code_hash: '0x0b1f412fbae26853ff7d082d422c2bdd9e2ff94ee8aaec11240a5b34cc6e890f',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x80f0d4bf6b3951911aa6b98cc609d477a8a10b903b35cfd528d098e95c36f680',
        },
        known_out_point: { tx_hash: '0x306961e0eb04ed972c60cb89a0aed1b0ef065d96d2fc0000c62db5275e32dc6f', index: 0 },
      },
    },
  },
  {
    id: 'COTA',
    label: 'CoTA',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Compact Token Aggregator (CoTA) SMT-based NFT & FT type script.',
    summary_vi: 'Type script tài sản nén CoTA (Compact Token Aggregator).',
    deployments: {
      mainnet: { code_hash: '0x1122a4fb54697cf2e6e3a96c9d80fd398a936559b90954c6e88eb7ba0cf652df', hash_type: 'type' },
      testnet: { code_hash: '0x89cd8003a0eaf8e65e0c31525b7d1d5c1becefd2ea75bb4cff87810ae37764d8', hash_type: 'type' },
    },
  },
  {
    id: 'DidCkb',
    label: 'DID CKB',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Web5 / CKB decentralized identifier (DID) type script.',
    summary_vi: 'Type script định danh phi tập trung DID CKB.',
    deployments: {
      mainnet: {
        code_hash: '0x4a06164dc34dccade5afe3e847a97b6db743e79f5477fa3295acf02849c5984a',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x55573ef6d78e3ca75170ff476176732309a8b31efe94320a954ded3d75c2cb18',
        },
        known_out_point: { tx_hash: '0xe2f74c56cdc610d2b9fe898a96a80118845f5278605d7f9ad535dad69ae015bf', index: 0 },
      },
      testnet: {
        code_hash: '0x510150477b10d6ab551a509b71265f3164e9fd4137fcb5a4322f49f03092c7c5',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0x3c27695173b888ed44ddf36f901789014384ad6c05a9137f3db9a0779c141c35',
        },
        known_out_point: { tx_hash: '0x0e7a830e2d5ebd05cd45a55f93f94559edea0ef1237b7233f49f7facfb3d6a6c', index: 0 },
      },
    },
  },
  {
    id: 'UniqueType',
    label: 'UniqueType',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Unique cell type script guaranteeing singleton creation.',
    summary_vi: 'Type script đảm bảo tạo cell đơn nhất.',
    deployments: {
      mainnet: { code_hash: '0x2c8c11c985da60b0a330c61a85507416d6382c130ba67f0c47ab071e00aec628', hash_type: 'data1' },
      testnet: {
        code_hash: '0x8e341bcfec6393dcd41e635733ff2dca00a6af546949f70c57a706c0f344df8b',
        hash_type: 'type',
        type_id_script: {
          code_hash: TYPE_ID_CODE_HASH,
          hash_type: 'type',
          args: '0xe04976b67600fd25ac50305f77b33aee2c12e3c18e63ece9119e5b32117884b5',
        },
      },
    },
  },
  {
    id: 'EasyToDiscoverType',
    label: 'EasyToDiscover',
    category: 'digital-object',
    is_standard: true,
    summary_en: 'Metadata discovery type script used with composable CKB contracts.',
    summary_vi: 'Type script đánh dấu metadata dễ tra cứu trên CKB.',
    deployments: {
      mainnet: { code_hash: '0xaba4430cc7110d699007095430a1faa72973edf2322ddbfd4d1d219cacf237af', hash_type: 'data1' },
      testnet: { code_hash: '0xaba4430cc7110d699007095430a1faa72973edf2322ddbfd4d1d219cacf237af', hash_type: 'data1' },
    },
  },
]

export const KNOWN_SCRIPTS: KnownScriptEntry[] = [
  ...CORE_SYSTEM_SCRIPTS,
  ...WALLET_AND_UTILITY_SCRIPTS,
  ...ASSET_AND_DOB_SCRIPTS,
]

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
