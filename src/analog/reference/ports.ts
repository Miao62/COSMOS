import type { Params } from "../../studio/types";
import { fullParams } from "./defaults";
import { resistorBias, selfBias } from "./bias";
import { bandPoint, voltageToCurrent } from "./bandgap";

export type ReferencePorts = {
  ref: number;
  vref: number;
  power: number;
  valid: boolean;
  voltageValid: boolean;
  reason: string;
};

// Iref is always BEFORE the user's mirror. The OTA accounts for its own copied
// currents. A PTAT tap uses only the two sensing legs, while CMFB or V/I also
// require the output leg. Never count the same bandgap twice.
export function referencePorts(values: Params): ReferencePorts {
  const p = fullParams(values),
    g = bandPoint(p);
  let ref = 0,
    power = 0,
    reason = "";
  switch (p.bias) {
    case 0:
      ref = p.mirror > 0 ? p.iss / p.mirror : 0;
      break;
    case 1: {
      const b = resistorBias(p);
      ref = b.current;
      reason = b.reason;
      power = p.vdd * ref;
      break;
    }
    case 2: {
      const b = selfBias(p);
      ref = b.current;
      reason = b.reason;
      power = 2 * p.vdd * ref;
      break;
    }
    case 3: {
      ref = g.coreValid ? g.iptat : 0;
      reason = g.coreReason;
      break;
    }
    case 4: {
      const b = voltageToCurrent(p, g);
      ref = b.i;
      power = b.power;
      reason = b.reason;
      break;
    }
    default:
      reason = "未知偏置来源";
  }
  if (p.useCM || p.bias === 4) power += g.power;
  else if (p.bias === 3) power += g.corePower;
  if (!reason && !(ref > 0 && Number.isFinite(ref)))
    reason = "请检查偏置电流与镜像比";
  const valid = !reason;
  return {
    ref: valid ? ref : 0,
    power,
    vref: g.valid ? g.vo : 0,
    valid,
    voltageValid: g.valid,
    reason: reason || (!g.valid && p.useCM ? g.reason : ""),
  };
}
