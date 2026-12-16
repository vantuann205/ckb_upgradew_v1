import * as bindings from '@ckb-js-std/bindings';
import { log } from '@ckb-js-std/core';

const MIN_CAPACITY_SHANNONS = 150n * 100_000_000n; // 150 CKB (upgraded floor)
const MAX_GROUP_OUTPUTS = 8;
const MAGIC_PREFIX = [0x43, 0x50, 0x56, 0x32]; // "CPV2"
const ERR_CAPACITY_TOO_LOW = 101;
const ERR_TOO_MANY_OUTPUTS = 102;
const ERR_INVALID_PREFIX = 103;

function main(): number {
  log.setLevel(log.LogLevel.Debug);
  bindings.loadScript();
  log.debug('cell-policy v1.1.0: >= 150 CKB floor, <= 8 outputs, CPV2 data header');

  let count = 0;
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
    count++;
    if (count > MAX_GROUP_OUTPUTS) {
      return ERR_TOO_MANY_OUTPUTS;
    }

    const capacity = new DataView(capBuf).getBigUint64(0, true);
    if (capacity < MIN_CAPACITY_SHANNONS) {
      return ERR_CAPACITY_TOO_LOW;
    }

    const data = new Uint8Array(bindings.loadCellData(i, bindings.SOURCE_GROUP_OUTPUT));
    if (data.length > 0) {
      if (
        data.length < MAGIC_PREFIX.length ||
        MAGIC_PREFIX.some((byte, idx) => data[idx] !== byte)
      ) {
        return ERR_INVALID_PREFIX;
      }
    }
  }

  return 0;
}

bindings.exit(main());
