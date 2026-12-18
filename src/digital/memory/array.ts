import { ladder } from "../front/wire";
import { positive, nonnegative, finite, linear } from "./numeric";

export const maskROM = ["1010", "0110", "1101", "0001"] as const;
export const dataBit = (row: number, col: number) =>
  Number(maskROM[row % 4][col % 4]);
export const cellKey = (row: number, col: number) => "cell" + row + "_" + col;
export const address = (row: number, col: number, n = 4) => {
  const bits = Math.log2(n);
  if (
    !Number.isInteger(bits) ||
    bits < 1 ||
    ![row, col].every((v) => Number.isInteger(v) && v >= 0 && v < n)
  )
    throw RangeError("地址超出阵列");
  const src = (v: number) => v.toString(2).padStart(bits, "0");
  return { index: row * n + col, binary: src(row) + " " + src(col), bits };
};
export type Cells = Record<string, number>;
export const cell = (p: Cells, r: number, c: number) =>
  p[cellKey(r, c)] ?? dataBit(r, c);
export const arrayDefaults = {
  row: 0,
  col: 0,
  size: 0,
  vdd: 1.2,
  cwire: 100e-15,
  cpar: 20e-15,
  cgate: 2e-15,
  cl: 20e-15,
  rd: 1000,
  rw: 1500,
  cw: 10e-15,
  threshold: 0.1,
  iread: 20e-6,
  restore: 1,
};
export function decode(p: Cells, edit = 0) {
  const n = 4 * 2 ** p.size;
  if (![4, 8, 16].includes(n)) throw RangeError("请选择 4、8 或 16 行阵列");
  const addr = address(p.row, p.col, n);
  positive(p.vdd, p.cwire, p.cl, p.iread, p.cw, p.rw, p.threshold);
  nonnegative(p.cpar, p.rd, p.cgate);
  if (p.threshold >= p.vdd) throw RangeError("位线检测门限需小于电源");
  const cbl = p.cwire + n * p.cpar;
  const wire = {
    rd: p.rd,
    rw: (p.rw * n) / 4,
    cw: (p.cw * n) / 4 + n * p.cgate,
    rx: 0,
  };
  const wl = ladder(wire, n),
    delay = wl.crossing(n);
  const develop = (cbl * p.threshold) / p.iread;
  const values = Array.from({ length: n }, (_, j) => cell(p, p.row, j));
  const shared = values.map(
    (v) => (p.vdd * (v * p.cl + cbl / 2)) / (p.cl + cbl),
  );
  const sensed = shared.map((v) =>
    Math.abs(v - p.vdd / 2) < 1e-12 ? null : v > p.vdd / 2 ? 1 : 0,
  );
  const updated: Cells = {};
  // edit 0 reads passively; 1 and 2 write the addressed cell. 3 explicitly
  // activates the DRAM row and overwrites the capacitor voltages after share.
  if (edit === 1 || edit === 2) updated[cellKey(p.row, p.col)] = edit - 1;
  if (edit === 3)
    shared.forEach((v, j) => {
      updated[cellKey(p.row, j)] =
        p.restore && sensed[j] !== null ? sensed[j]! : v / p.vdd;
    });
  return {
    addr,
    n,
    cbl,
    wire,
    wl,
    delay,
    develop,
    values,
    shared,
    sensed,
    updated,
  };
}
export const romDefaults = {
  row: 0,
  col: 0,
  nand: 0,
  cbl: 180e-15,
  ron: 5000,
  vdd: 1.2,
  threshold: 0.6,
  pulse: 4e-9,
  vt: 0.4,
  vpass: 1.2,
};
export function rom(p: Cells) {
  const addr = address(p.row, p.col);
  positive(p.cbl, p.ron, p.vdd, p.threshold, p.pulse);
  nonnegative(p.vt, p.vpass);
  if (p.threshold >= p.vdd) throw RangeError("检测门限需低于预充电压");
  const columns = Array.from({ length: 4 }, (_, col) => {
    const devices = maskROM.map((_, row) => {
      const mask = dataBit(row, col);
      const transistor = p.nand ? mask === 1 : mask === 0;
      const gate = p.nand
        ? row === p.row
          ? 0
          : p.vpass
        : row === p.row
          ? p.vdd
          : 0;
      const on = transistor ? gate > p.vt : !!p.nand;
      return { row, transistor, gate, on };
    });
    const closed = p.nand
      ? devices.every((q) => q.on)
      : devices.some((q) => q.on);
    // In NAND each short has zero resistance. A common on-switch gives
    // the all-short column a finite read path. NOR discharges in one device.
    const series = p.nand ? 1 + devices.filter((q) => q.transistor).length : 1;
    const r = series * p.ron,
      tau = r * p.cbl;
    const voltage = (t: number) =>
      closed ? p.vdd * Math.exp(-t / tau) : p.vdd;
    const end = voltage(p.pulse),
      bit =
        Math.abs(end - p.threshold) < 1e-12 ? null : end > p.threshold ? 1 : 0;
    const expected = dataBit(p.row, col);
    return {
      col,
      devices,
      closed,
      series,
      r,
      tau,
      voltage,
      end,
      bit,
      expected,
      ok: expected === bit,
    };
  });
  return { addr, columns, selected: columns[p.col] };
}
/** Gaussian upper tail from the complementary error function, using
 * a stable rational/exponential approximation (absolute error < 10⁻⁷). */
export function normalTail(z: number) {
  if (Number.isNaN(z)) throw RangeError("标准化阈值无效");
  if (!z) return 0.5;
  const x = Math.abs(z) / Math.SQRT2,
    t = 1 / (1 + 0.5 * x);
  const poly = [
    -1.26551223, 1.00002368, 0.37409196, 0.09678418, -0.18628806, 0.27886807,
    -1.13520398, 1.48851587, -0.82215223, 0.17087277,
  ].reduceRight((sum, k) => k + t * sum, 0);
  const q = 0.5 * t * Math.exp(-x * x + poly);
  return z < 0 ? 1 - q : q;
}
export function distribution(
  bits: number,
  sigma: number,
  drift: number,
  reference: number,
) {
  if (![1, 2, 3, 4].includes(bits)) throw RangeError("每个单元存放 1 至 4 bit");
  positive(sigma);
  finite(drift, reference);
  const levels = 2 ** bits;
  const means = linear(0.4, 1.6, levels).map((v) => v + drift),
    spacing = 1.2 / (levels - 1);
  const thresholds = means
    .slice(1)
    .map((v) => v - drift - spacing / 2 + reference);
  const errors = means.map((mu, i) => {
    const below = i > 0 ? normalTail((mu - thresholds[i - 1]) / sigma) : 0;
    const above = i < levels - 1 ? normalTail((thresholds[i] - mu) / sigma) : 0;
    return below + above;
  });
  const ser = errors.reduce((a, b) => a + b, 0) / levels;
  return { levels, means, thresholds, spacing, errors, ser };
}
export const flashDefaults = {
  col: 0,
  bitsMode: 1,
  page: 0,
  qfg: -0.4e-15,
  ccg: 1e-15,
  stepQ: 0.4e-15,
  vt0: 0.4,
  read: 0.6,
  vpass: 2.2,
  vdd: 1.2,
  nand: 0,
  row: 1,
  bits: 2,
  sigma: 0.05,
  drift: 0,
  reference: 0,
  power: 1,
  command: 2,
};
export function flash(p: Cells) {
  positive(p.ccg, p.vdd, p.stepQ);
  nonnegative(p.vt0, p.read, p.vpass);
  finite(p.qfg);
  address(p.row, p.col);
  const shift = -p.qfg / p.ccg,
    vt = p.vt0 + shift;
  const string = [0, 1, 2, 3].map((i) => {
    const gate = i === p.row ? p.read : p.nand ? p.vpass : 0;
    const threshold =
      i === p.row ? vt : p.vt0 - flashCharge(p, i, p.col) / p.ccg;
    return { gate, threshold, on: !!p.power && gate > threshold };
  });
  const blocked = !!p.nand && string.some((z, i) => i !== p.row && !z.on);
  const result = !p.power || blocked ? null : string[p.row].on ? 0 : 1;
  return {
    shift,
    vt,
    string,
    blocked,
    result,
    ...distribution(p.bits, p.sigma, p.drift, p.reference),
  };
}
/** Single-cell demonstration. A program pulse deposits –stepQ once.
 * Power changes never overwrite the floating gate. */
export function flashAction(p: Cells, command: number): Cells {
  if (!p.power && command !== 3) return {};
  if (command === 3) return { power: 1 - p.power, command: 3 };
  if (command === 0) return { qfg: p.qfg - p.stepQ, command };
  if (command === 1) return { qfg: 0, command };
  return { command: 2 };
}
export const flashPages = ["1010", "0101", "1111", "0000"];
const fgKey = (row: number, col: number) => "fg" + row + "_" + col;
export function flashCharge(p: Cells, row: number, col: number) {
  return row === p.row && col === p.col
    ? p.qfg
    : (p[fgKey(row, col)] ?? -row * 0.4e-15);
}
/** Store each physical floating-gate charge separately from the address.
 * Page program is selective addition of electrons. Block erase affects the
 * entire 4×4 teaching block. Changing an address never moves stored charge. */
export function flashEdit(p: Cells, e: Cells): Cells {
  const q = { ...p, ...e, [fgKey(p.row, p.col)]: p.qfg };
  address(q.row, q.col);
  if (e.bitsMode !== undefined) q.bits = e.bitsMode + 1;
  else q.bitsMode = q.bits - 1;
  if (e.command === 4 && p.power) {
    const row = flashPages[q.page];
    if (!row) throw RangeError("页数据无效");
    for (let col = 0; col < 4; col++) {
      const id = fgKey(q.row, col);
      q[id] = flashCharge(p, q.row, col) - (row[col] === "1" ? q.stepQ : 0);
    }
  }
  if (e.command === 5 && p.power) {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) q[fgKey(r, c)] = 0;
  }
  if (e.qfg !== undefined) q[fgKey(q.row, q.col)] = e.qfg;
  q.qfg = q[fgKey(q.row, q.col)] ?? -q.row * 0.4e-15;
  if ((e.row !== undefined || e.col !== undefined) && e.command === undefined)
    q.command = q.power ? 2 : 3;
  return q;
}
