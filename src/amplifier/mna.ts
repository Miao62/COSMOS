import type { SmallSignalResult } from "./types";
type Node = string;
export type Branch = { a: Node; b: Node; g: number };
export interface Mos {
  d: Node;
  g: Node;
  s: Node;
  b: Node;
  gm: number;
  gmb: number;
  gds: number;
}
export interface Network {
  branches: Branch[];
  mos: Mos[];
  /** Terminations are separate so the output experiment can remove RL. */
  gLoad: number;
  gSig: number;
}
export const conductance = (r: number) => (r === Infinity ? 0 : 1 / r);
export const resistance = (g: number) => (g === 0 ? Infinity : 1 / g);

// Express a set of SI conductances as integers with one common denominator.
// Fraction-free elimination keeps cancellations exact (e.g. ideal cascode
// or open source). No pivot tolerance can turn a finite resistor into an open.
function integerScale(values: number[]) {
  let places = 0;
  const terms = values.map((v) => {
    if (!Number.isFinite(v) || v < 0)
      throw new RangeError("Expected nonnegative finite conductance");
    const [m, e] = v.toExponential().split("e");
    const digits = m.replace(".", "");
    const exp = Number(e) - digits.length + 1;
    places = Math.max(places, -exp);
    return { digits, exp };
  });
  return {
    unit: 10n ** BigInt(places),
    coeff: terms.map(
      ({ digits, exp }) => BigInt(digits) * 10n ** BigInt(exp + places),
    ),
  };
}
function ratio(a: bigint, b: bigint) {
  if (!b) return Infinity;
  if (!a) return 0;
  const x = Number(a),
    y = Number(b);
  if (Number.isFinite(x) && Number.isFinite(y)) return x / y;
  const u = String(a < 0n ? -a : a),
    v = String(b < 0n ? -b : b);
  const head = (z: string) => Number(z[0] + "." + z.slice(1, 17));
  return (
    (a < 0n !== b < 0n ? -1 : 1) *
    Number(String(head(u) / head(v)) + "e" + (u.length - v.length))
  );
}
function floating(reason: string): SmallSignalResult {
  return {
    status: "floating",
    reason,
    avNode: null,
    avTotal: null,
    rin: Infinity,
    rout: Infinity,
    routLoaded: Infinity,
    routClamped: Infinity,
    gmEff: null,
    gmSystem: null,
  };
}
/** MNA with known voltage nodes eliminated. "0" is AC ground.
 * After internal nodes, port currents into the network are Y · [vin, vout].
 * In particular y21 = -isc / vin. Both polarities use drain-to-source current.
 */
export function solve(n: Network): SmallSignalResult {
  const stamps: [Node, Node, Node, Node, number][] = [];
  const nodes = new Set<Node>();
  function stamp(d: Node, s: Node, p: Node, m: Node, k: number) {
    for (const v of [d, s, p, m])
      if (v !== "0" && v !== "in" && v !== "out") nodes.add(v);
    if (k !== 0 && p !== m && d !== s) stamps.push([d, s, p, m, k]);
  }
  for (const { a, b, g } of n.branches) stamp(a, b, a, b, g);
  for (const { d, s, g, b, gm, gmb, gds } of n.mos) {
    stamp(d, s, g, s, gm);
    stamp(d, s, b, s, gmb);
    stamp(d, s, d, s, gds);
  }
  const short = n.gSig === Infinity;
  const { unit, coeff } = integerScale([
    ...stamps.map((t) => t[4]),
    n.gLoad,
    short ? 0 : n.gSig,
  ]);
  const names = [...nodes, "in", "out"],
    size = names.length;
  const y = names.map(() => Array<bigint>(size).fill(0n));
  function add(i: Node, j: Node, k: bigint) {
    if (i !== "0" && j !== "0") y[names.indexOf(i)][names.indexOf(j)] += k;
  }
  stamps.forEach(([d, s, p, m], i) => {
    const k = coeff[i];
    add(d, p, k);
    add(d, m, -k);
    add(s, p, -k);
    add(s, m, k);
  });
  // Bareiss Schur complement. The last 2x2 block shares denominator q.
  let prev = 1n;
  const t = nodes.size;
  for (let k = 0; k < t; k++) {
    let r = k;
    while (r < t && !y[r][k]) r++;
    if (r === t)
      return floating("内部节点 " + names[k] + " 浮空，KCL 无唯一解。");
    [y[r], y[k]] = [y[k], y[r]];
    const pivot = y[k][k];
    for (let i = k + 1; i < size; i++)
      for (let j = k + 1; j < size; j++)
        y[i][j] = (pivot * y[i][j] - y[i][k] * y[k][j]) / prev;
    prev = pivot;
  }
  const q = unit * prev,
    a = y[t][t],
    b = y[t][t + 1],
    c = y[t + 1][t],
    d = y[t + 1][t + 1];
  const load = coeff[stamps.length] * prev,
    sig = coeff[stamps.length + 1] * prev;
  const h = d + load,
    det = a * h - b * c;
  // Terminate input in Rsig and ground vsig for output impedance.
  const drive = a + sig;
  function impedance(out: bigint) {
    return short || !b ? ratio(q, out) : ratio(q * drive, drive * out - b * c);
  }
  const gmEff = ratio(c, q);
  const result: SmallSignalResult = {
    status: "ok",
    avNode: h ? ratio(-c, h) : null,
    avTotal: short
      ? h
        ? ratio(-c, h)
        : null
      : sig && det + sig * h
        ? ratio(-c * sig, det + sig * h)
        : null,
    rin: ratio(q * h, det),
    rout: impedance(d),
    routLoaded: impedance(h),
    routClamped: ratio(q, h),
    gmEff,
    gmSystem: short ? gmEff : drive ? ratio(c * sig, q * drive) : null,
  };
  if (!h)
    return {
      ...result,
      status: c ? "unbounded" : "floating",
      reason: c
        ? "输出对交流地的电导为零，增益无界。接入有限负载或启用输出电阻。"
        : "输出节点浮空，无法确定电压。",
    };
  if (!short && !sig)
    return {
      ...result,
      status: "disconnected",
      reason: "信号源已断开，节点增益仍按独立的输入测试电压求解。",
    };
  if (result.avTotal === null)
    return {
      ...result,
      status: "floating",
      reason: "端口矩阵奇异，信号源无法唯一确定节点电压。",
    };
  return result;
}
