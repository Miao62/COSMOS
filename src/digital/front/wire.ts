import { bisect } from "../mos";
import { count, positive, requireRange } from "./math";
export type WireParams = {
  rd: number;
  rw: number;
  cw: number;
  rx: number;
  cd?: number;
};
export const defaultWire = { rd: 1e3, rw: 4e3, cw: 40e-15, rx: 10e-15 };
export type Metal = {
  rho: number;
  l: number;
  w: number;
  t: number;
  d: number;
  eps: number;
  fringe: number;
  coupling: number;
};
export function metalLine(p: Metal) {
  const { rho, l, w, t, d, eps, fringe, coupling } = p;
  for (const v of [rho, l, w, t, d, eps]) positive("导线参数", v);
  requireRange("边缘电容", fringe, 0);
  requireRange("邻线耦合", coupling, 0);
  const sheet = rho / t,
    plate = (eps * w * l) / d;
  return {
    sheet,
    rw: (sheet * l) / w,
    plate,
    edge: fringe * l,
    cw: plate + fringe * l,
    cc: coupling * l,
  };
}
/** Only simultaneous, equal-slew, equal-amplitude edges. Direction +1
 * means both lines switch together. No transient crosstalk claim. */
export function coupled(cap: number, cc: number, direction: number) {
  requireRange("耦合电容", cc, 0);
  if (![-1, 0, 1].includes(direction)) throw RangeError("相邻线状态无效");
  return positive("线电容", cap) + (1 - direction) * cc;
}
export function elmoreTerms(p: WireParams, n = 4) {
  count("分段数", n, 64);
  const { rd, rw, cw, rx, cd = 0 } = p;
  positive("Rw", rw);
  positive("Cw", cw);
  requireRange("Rd", rd, 0);
  requireRange("Crx", rx, 0);
  requireRange("Cd", cd, 0);
  const terms = Array.from({ length: n + 1 }, (_, i) => {
    const r = i === 0 ? rd : rw / n;
    const downstream = i === 0 ? cd + cw + rx : cw * ((n - i + 1) / n) + rx;
    return { r, downstream, delay: r * downstream };
  });
  const driver = rd * (cd + cw + rx),
    self = (rw * cw * (n + 1)) / (2 * n),
    load = rw * rx;
  const elmore = driver + self + load;
  return { terms, driver, self, load, elmore };
}

/** Orthogonal Jacobi rotations of the small symmetric, dimensionless
 * τ·C^(-1/2) G C^(-1/2). The voltage then comes from a matrix exponential;
 * no independent one-pole approximation is made for any ladder node. */
function spectrum(a: number[][]) {
  const n = a.length;
  const u: number[][] = a.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
  for (let k = 0; k < 70; k++) {
    let quiet = true;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const aa = a[i][i],
          bb = a[j][j],
          ab = a[i][j];
        if (Math.abs(ab) <= 3e-15 * Math.sqrt(aa * bb)) continue;
        quiet = false;
        const cot = (0.5 * (bb - aa)) / ab;
        const t = (cot >= 0 ? 1 : -1) / (Math.abs(cot) + Math.hypot(1, cot));
        const c = 1 / Math.hypot(1, t),
          s = c * t;
        for (let m = 0; m < n; m++) {
          if (m !== i && m !== j) {
            const ai = a[m][i],
              aj = a[m][j];
            a[i][m] = a[m][i] = c * ai - s * aj;
            a[j][m] = a[m][j] = s * ai + c * aj;
          }
          const ui = u[m][i],
            uj = u[m][j];
          u[m][i] = c * ui - s * uj;
          u[m][j] = s * ui + c * uj;
        }
        a[i][i] = aa - ab * t;
        a[j][j] = bb + ab * t;
        a[i][j] = a[j][i] = 0;
      }
    if (quiet) {
      const values = a.map((r, i) => positive("RC 模态衰减率", r[i]));
      return { values, u };
    }
  }
  throw RangeError("分段 RC 模态未收敛");
}

export function ladder(p: WireParams, n = 4) {
  const { rd, rw, cw, rx, cd = 0 } = p;
  const { elmore } = elmoreTerms(p, n);
  const r = rw / n,
    hasNear = cd > 0 && rd > 0;
  const caps = Array.from(
    { length: n },
    (_, i) => cw / n + (i === n - 1 ? rx : 0),
  );
  if (hasNear) caps.unshift(cd);
  const sq = caps.map(Math.sqrt),
    size = sq.length;
  const mat = sq.map(() => Array<number>(size).fill(0));
  for (let j = 0; j < size; j++) {
    const g = 1 / (j === 0 ? (hasNear ? rd : rd + r) : r);
    mat[j][j] += (g * elmore) / caps[j];
    if (j > 0) {
      mat[j - 1][j - 1] += (g * elmore) / caps[j - 1];
      mat[j - 1][j] = mat[j][j - 1] = (-g * elmore) / (sq[j] * sq[j - 1]);
    }
  }
  const { values, u } = spectrum(mat);
  const initial = sq.map((_, k) =>
    sq.reduce((sum, q, j) => sum + q * u[j][k], 0),
  );
  const modes = u.map((row, i) => row.map((q, k) => (q * initial[k]) / sq[i]));
  const rates = values.map((v) => v / elmore);
  function component(t: number, i: number, slope = false): number {
    requireRange("时间", t, 0);
    requireRange("探针", i, 0, n);
    if (!Number.isInteger(i)) throw RangeError("节点编号必须为整数");
    if (!hasNear && i === 0)
      return ((slope ? 0 : r) + rd * component(t, 1, slope)) / (rd + r);
    if (t === 0 && !slope) return 0;
    const weights = modes[i - (hasNear ? 0 : 1)];
    let v = slope ? 0 : 1;
    for (let k = 0; k < size; k++)
      v += weights[k] * Math.exp(-rates[k] * t) * (slope ? rates[k] : -1);
    return v;
  }
  function crossing(i: number, fraction = 0.5) {
    requireRange("交越比例", fraction, 0, 0.999999999);
    if (component(0, i) >= fraction) return 0;
    let end = elmore;
    while (component(end, i) < fraction && end < elmore * 1e4) end *= 2;
    return bisect((t) => component(t, i) - fraction, 0, end, elmore * 1e-12);
  }
  return { at: component, crossing, rates, elmore };
}

export function wireDelay(p: WireParams, n = 4) {
  const model = ladder(p, n);
  const lumped = (p.rd + p.rw) * (p.cw + p.rx);
  return {
    elmore: model.elmore,
    lumped,
    lumped50: lumped * Math.LN2,
    far50: model.crossing(n),
    near50: model.crossing(0),
  };
}

export function scaleLength(p: WireParams, multiplier: number, n = 4) {
  positive("长度倍率", multiplier);
  const q = { ...p, rw: p.rw * multiplier, cw: p.cw * multiplier };
  return { ...q, ...elmoreTerms(q, n), far50: ladder(q, n).crossing(n) };
}
export type Repeater = WireParams & {
  cin: number;
  bufferR: number;
  bufferC: number;
  vdd: number;
  freq: number;
};
export function repeater(p: Repeater, m: number, size: number, n = 4) {
  count("线段数", m, 12);
  positive("缓冲器尺寸", size);
  positive("VDD", p.vdd);
  positive("单位 Cin", p.cin);
  positive("缓冲器 R", p.bufferR);
  requireRange("缓冲器 Cd", p.bufferC, 0);
  requireRange("频率", p.freq, 0);
  const segment = (first: boolean, last: boolean) => ({
    rd: first ? p.rd : p.bufferR / size,
    cd: first ? (p.cd ?? 0) : p.bufferC * size,
    rw: p.rw / m,
    cw: p.cw / m,
    rx: last ? p.rx : p.cin * size,
  });
  const first = segment(true, m === 1),
    middle = segment(false, false),
    last = segment(false, true);
  const far = (q: WireParams) => ladder(q, n).crossing(n);
  const start = far(first),
    interior = m > 2 ? far(middle) : 0,
    end = m > 1 ? far(last) : 0;
  const delay = start + Math.max(0, m - 2) * interior + end;
  const capacitance =
    p.cw + p.rx + (p.cd ?? 0) + (m - 1) * (p.cin + p.bufferC) * size;
  const energy = capacitance * p.vdd ** 2;
  return {
    m,
    size,
    start,
    interior,
    end,
    delay,
    capacitance,
    energy,
    power: energy * p.freq,
    inverted: m % 2 === 0,
    first,
    middle,
    last,
  };
}
export function scanRepeaters(
  p: Repeater,
  n: number,
  maxDelay: number,
  maxPower: number,
  sizes = [0.5, 1, 2, 3, 4, 6, 8],
) {
  positive("延时预算", maxDelay);
  requireRange("功耗预算", maxPower, 0);
  const points = Array.from({ length: 12 }, (_, i) =>
    (i ? sizes : [1]).map((size) => {
      const point = repeater(p, i + 1, size, n);
      const late = point.delay > maxDelay,
        hot = point.power > maxPower;
      return { ...point, late, hot, valid: !late && !hot };
    }),
  ).flat();
  const best = points
    .filter((q) => q.valid)
    .sort((a, b) => a.power - b.power || a.delay - b.delay)[0];
  return {
    points,
    best,
    late: points.filter((q) => q.late).length,
    hot: points.filter((q) => q.hot).length,
  };
}
