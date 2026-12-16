import * as bindings from '@ckb-js-std/bindings';
import { log } from '@ckb-js-std/core';

const MIN_CAPACITY_SHANNONS = 100n * 100_000_000n; // 100 CKB
const ERR_CAPACITY_TOO_LOW = 101;

function main(): number {
  log.setLevel(log.LogLevel.Debug);
  bindings.loadScript();
  log.debug('cell-policy v1.0.0: enforcing >= 100 CKB per group output');

  for (let i = 0; ; i++) {
    let capBuf: ArrayBuffer;
    try {
      capBuf = bindings.loadCellByField(
        i,
        bindings.SOURCE_GROUP_OUTPUT,
        bindings.CELL_FIELD_CAPACITY,
      );
    } catch {
      break;
    }
    const capacity = new DataView(capBuf).getBigUint64(0, true);
    if (capacity < MIN_CAPACITY_SHANNONS) {
      return ERR_CAPACITY_TOO_LOW;
    }
  }

  return 0;
}

bindings.exit(main());
