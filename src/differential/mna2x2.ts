import type {
  DiffDesign,
  EffectiveParams,
  FreqPoint,
  TransferMatrixResult,
} from "./types";

export interface Complex {
  re: number;
  im: number;
}

const C0: Complex = { re: 0, im: 0 };
const cAdd = (a: Complex, b: Complex): Complex => ({
  re: a.re + b.re,
  im: a.im + b.im,
});
const cSub = (a: Complex, b: Complex): Complex => ({
  re: a.re - b.re,
  im: a.im - b.im,
});
const cMul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
const cDiv = (a: Complex, b: Complex): Complex => {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) return { re: NaN, im: NaN };
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
};
const cAbs = (a: Complex) => Math.hypot(a.re, a.im);

export const cond = (r: number) =>
  !Number.isFinite(r) ? 0 : r <= 0 ? Infinity : 1 / r;

export interface SmallSignalMos {
  d: string;
  g: string;
  s: string;
  b: string;
  gm: number;
  gmb: number;
  gds: number;
}

export interface SmallSignalBranch {
  a: string;
  b: string;
  g: number; // Real conductance S (0 = open)
  c?: number; // Capacitance F (optional for frequency analysis)
}

export interface DiffNetlist {
  mos: SmallSignalMos[];
  branches: SmallSignalBranch[];
}

/**
 * Solves a linear system Y * v = rhs over Complex numbers using partial pivoting.
 * Returns null if the matrix is singular (floating/unbounded node).
 */
function solveComplexLinear(A: Complex[][], rhs: Complex[]): Complex[] | null {
  const n = A.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row.map((z) => ({ ...z })), { ...rhs[i] }]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxMag = cAbs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const m = cAbs(M[r][col]);
      if (m > maxMag) {
        maxMag = m;
        pivotRow = r;
      }
    }
    // Scale-aware singularity guard
    let rowMax = 0;
    for (let c = col; c < n; c++)
      rowMax = Math.max(rowMax, cAbs(M[pivotRow][c]));
    if (maxMag === 0 || (rowMax > 0 && maxMag < 1e-15 * rowMax)) return null;
    if (maxMag < 1e-22) return null;

    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }
    const piv = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = cDiv(M[r][col], piv);
      if (factor.re === 0 && factor.im === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] = cSub(M[r][c], cMul(factor, M[col][c]));
      }
    }
  }

  const x: Complex[] = Array.from({ length: n }, () => ({ ...C0 }));
  for (let r = n - 1; r >= 0; r--) {
    let acc = M[r][n];
    for (let c = r + 1; c < n; c++) {
      acc = cSub(acc, cMul(M[r][c], x[c]));
    }
    x[r] = cDiv(acc, M[r][r]);
    if (!Number.isFinite(x[r].re) || !Number.isFinite(x[r].im)) return null;
  }
  return x;
}

/**
 * Stamps the unified 4-terminal MOSFET + passive branch network for unknown nodes,
 * given fixed AC voltage sources on known nodes (e.g. "0" = 0, "in1" = v1, "in2" = v2)
 * and optional external test currents injected into unknown nodes.
 */
export function solveNetworkWithSources(
  net: DiffNetlist,
  knownVoltages: Record<string, Complex>,
  currentInjections: Record<string, Complex>,
  omega = 0,
): Record<string, Complex> | null {
  const unknownSet = new Set<string>();
  const touch = (n: string) => {
    if (n !== "0" && !(n in knownVoltages)) unknownSet.add(n);
  };
  for (const br of net.branches) {
    touch(br.a);
    touch(br.b);
  }
  for (const m of net.mos) {
    touch(m.d);
    touch(m.g);
    touch(m.s);
    touch(m.b);
  }
  for (const k of Object.keys(currentInjections)) touch(k);

  const unknowns = [...unknownSet];
  const idx = new Map(unknowns.map((u, i) => [u, i]));
  const n = unknowns.length;
  const Y: Complex[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => ({ ...C0 })),
  );
  const rhs: Complex[] = unknowns.map((u) =>
    currentInjections[u] ? { ...currentInjections[u] } : { ...C0 },
  );

  // Stamp VCCS: current y*(Vp - Vm) leaves node d and enters node s.
  function stampVccs(d: string, s: string, p: string, m: string, y: Complex) {
    if (y.re === 0 && y.im === 0) return;
    const addEntry = (rowNode: string, colNode: string, sign: number) => {
      const r = idx.get(rowNode);
      if (r === undefined) return;
      const val = { re: y.re * sign, im: y.im * sign };
      if (colNode === "0") return;
      const c = idx.get(colNode);
      if (c !== undefined) {
        Y[r][c] = cAdd(Y[r][c], val);
      } else if (colNode in knownVoltages) {
        // Move known voltage term to RHS: Y*v_unknown = I - Y_known*v_known
        rhs[r] = cSub(rhs[r], cMul(val, knownVoltages[colNode]));
      }
    };
    addEntry(d, p, +1);
    addEntry(d, m, -1);
    addEntry(s, p, -1);
    addEntry(s, m, +1);
  }

  for (const br of net.branches) {
    const y: Complex = { re: br.g, im: omega * (br.c ?? 0) };
    stampVccs(br.a, br.b, br.a, br.b, y);
  }
  for (const m of net.mos) {
    if (m.gm !== 0) stampVccs(m.d, m.s, m.g, m.s, { re: m.gm, im: 0 });
    if (m.gmb !== 0) stampVccs(m.d, m.s, m.b, m.s, { re: m.gmb, im: 0 });
    if (m.gds !== 0) stampVccs(m.d, m.s, m.d, m.s, { re: m.gds, im: 0 });
  }

  const sol = solveComplexLinear(Y, rhs);
  if (!sol) return null;

  const out: Record<string, Complex> = { "0": { ...C0 }, ...knownVoltages };
  unknowns.forEach((u, i) => {
    out[u] = sol[i];
  });
  return out;
}

/**
 * Builds the exact low-frequency (and tail-CP) small-signal netlist for any
 * Differential Lab configuration — unified across basic pair, source degeneration
 * (classic & split-tail), finite tail RSS + CP, mismatch, active/hybrid loads,
 * and NMOS/PMOS/both Cascode stacks.
 */
export function buildDifferentialNetlist(
  d: DiffDesign,
  eff: EffectiveParams,
): DiffNetlist {
  const mos: SmallSignalMos[] = [];
  const branches: SmallSignalBranch[] = [];

  const bodyNode = (src: string) => (d.bodyTie === "source" ? src : "0");
  const hasDegen = d.patches.rs && eff.rs > 0;
  const splitTail = hasDegen && d.degenTopo === "split-tail";
  const pseudo = d.patches.pseudoDiff;

  // Source nodes for M1 and M2
  let s1 = "vp";
  let s2 = "vp";
  if (pseudo) {
    s1 = hasDegen ? "s1" : "0";
    s2 = hasDegen ? "s2" : "0";
    if (hasDegen) {
      branches.push({ a: "s1", b: "0", g: cond(eff.rs) });
      branches.push({ a: "s2", b: "0", g: cond(eff.rs) });
    }
  } else if (splitTail) {
    // Improved no-DC-drop degeneration: two separate Iss/2 tails (each with 2*Rss
    // so parallel combination equals Rss) bridged by 2*Rs between s1 and s2.
    s1 = "s1";
    s2 = "s2";
    branches.push({ a: "s1", b: "s2", g: cond(2 * eff.rs) });
    const gHalfTail = cond(eff.rss) / 2;
    const cHalfTail = eff.cp / 2;
    if (gHalfTail > 0 || cHalfTail > 0) {
      branches.push({ a: "s1", b: "0", g: gHalfTail, c: cHalfTail });
      branches.push({ a: "s2", b: "0", g: gHalfTail, c: cHalfTail });
    }
  } else {
    if (hasDegen) {
      s1 = "s1";
      s2 = "s2";
      branches.push({ a: "s1", b: "vp", g: cond(eff.rs) });
      branches.push({ a: "s2", b: "vp", g: cond(eff.rs) });
    }
    const gTail = cond(eff.rss);
    if (gTail > 0 || eff.cp > 0) {
      branches.push({ a: "vp", b: "0", g: gTail, c: eff.cp });
    }
  }

  // Drain nodes for M1 and M2 (either directly out1/out2 or internal cascode vx1/vx2)
  const useNmosCas =
    d.experiment === "cascode" &&
    (d.cascodeMode === "nmos" || d.cascodeMode === "both");
  const usePmosCas =
    d.experiment === "cascode" &&
    (d.cascodeMode === "pmos" || d.cascodeMode === "both");

  const d1 = useNmosCas ? "vx1" : "out1";
  const d2 = useNmosCas ? "vx2" : "out2";

  // Input pair M1, M2
  mos.push({
    d: d1,
    g: "in1",
    s: s1,
    b: bodyNode(s1),
    gm: eff.gm1,
    gmb: eff.gmb1,
    gds: cond(eff.ro1),
  });
  mos.push({
    d: d2,
    g: "in2",
    s: s2,
    b: bodyNode(s2),
    gm: eff.gm2,
    gmb: eff.gmb2,
    gds: cond(eff.ro2),
  });

  // Optional NMOS Cascode transistors M3, M4 (Gate at AC ground)
  if (useNmosCas) {
    const gdsCasN = d.patches.clm ? cond(d.values.roCasN) : 0;
    const gmbCasN =
      d.patches.body && d.bodyTie === "ground"
        ? d.values.gmCasN * (eff.gmAvg > 0 ? eff.gmb1 / eff.gm1 || 0 : 0)
        : 0;
    mos.push({
      d: "out1",
      g: "0",
      s: "vx1",
      b: bodyNode("vx1"),
      gm: d.values.gmCasN,
      gmb: gmbCasN,
      gds: gdsCasN,
    });
    mos.push({
      d: "out2",
      g: "0",
      s: "vx2",
      b: bodyNode("vx2"),
      gm: d.values.gmCasN,
      gmb: gmbCasN,
      gds: gdsCasN,
    });
  }

  // Load Stage (PMOS Cascode overrides standard load when enabled in Cascode experiment)
  if (usePmosCas) {
    // Upper PMOS M7/M8 (source=VDD->0, gate=Vb->0, drain=vp1/vp2) + cascode M5/M6 (source=vp1/vp2, gate=0, drain=out1/out2)
    const gdsP7 = cond(eff.roP1);
    const gdsP8 = cond(eff.roP2);
    const gdsCasP = d.patches.clm ? cond(d.values.roCasP) : 0;
    const gmbCasP =
      d.patches.body && d.bodyTie === "ground" ? d.values.gmCasP * 0.2 : 0;

    // M7, M8 biased at AC ground -> pure gdsP to AC ground from vp1, vp2
    mos.push({ d: "vp1", g: "0", s: "0", b: "0", gm: 0, gmb: 0, gds: gdsP7 });
    mos.push({ d: "vp2", g: "0", s: "0", b: "0", gm: 0, gmb: 0, gds: gdsP8 });
    // Cascode PMOS M5, M6
    mos.push({
      d: "out1",
      g: "0",
      s: "vp1",
      b: bodyNode("vp1"),
      gm: d.values.gmCasP,
      gmb: gmbCasP,
      gds: gdsCasP,
    });
    mos.push({
      d: "out2",
      g: "0",
      s: "vp2",
      b: bodyNode("vp2"),
      gm: d.values.gmCasP,
      gmb: gmbCasP,
      gds: gdsCasP,
    });
  } else if (d.load === "resistor") {
    branches.push({ a: "out1", b: "0", g: cond(eff.rd1) });
    branches.push({ a: "out2", b: "0", g: cond(eff.rd2) });
  } else if (d.load === "diode") {
    // Diode-connected PMOS: gate = drain = out1/out2, source = body = AC GND
    mos.push({
      d: "out1",
      g: "out1",
      s: "0",
      b: "0",
      gm: eff.gmPDiode,
      gmb: 0,
      gds: cond(eff.roP1),
    });
    mos.push({
      d: "out2",
      g: "out2",
      s: "0",
      b: "0",
      gm: eff.gmPDiode,
      gmb: 0,
      gds: cond(eff.roP2),
    });
  } else if (d.load === "pmos-cs") {
    // PMOS current source load: gate = source = body = AC GND -> pure roP
    mos.push({
      d: "out1",
      g: "0",
      s: "0",
      b: "0",
      gm: 0,
      gmb: 0,
      gds: cond(eff.roP1),
    });
    mos.push({
      d: "out2",
      g: "0",
      s: "0",
      b: "0",
      gm: 0,
      gmb: 0,
      gds: cond(eff.roP2),
    });
  } else if (d.load === "hybrid") {
    // Diode-connected PMOS carrying (1-alpha)*Iss/2 in parallel with PMOS CS carrying alpha*Iss/2
    mos.push({
      d: "out1",
      g: "out1",
      s: "0",
      b: "0",
      gm: eff.gmPDiode,
      gmb: 0,
      gds: cond(eff.roP1),
    });
    mos.push({
      d: "out2",
      g: "out2",
      s: "0",
      b: "0",
      gm: eff.gmPDiode,
      gmb: 0,
      gds: cond(eff.roP2),
    });
    if (d.values.alpha > 0) {
      mos.push({
        d: "out1",
        g: "0",
        s: "0",
        b: "0",
        gm: 0,
        gmb: 0,
        gds: cond(eff.roPBoost),
      });
      mos.push({
        d: "out2",
        g: "0",
        s: "0",
        b: "0",
        gm: 0,
        gmb: 0,
        gds: cond(eff.roPBoost),
      });
    }
  }

  return { mos, branches };
}

function cleanZero(v: number, tol = 1e-13): number {
  return Math.abs(v) < tol ? 0 : v;
}

/**
 * Evaluates the exact low-frequency 2x2 transfer matrix, VP follower ratios,
 * single-ended & differential output impedances, short-circuit Gm, and CMRR.
 */
export function solveTransferMatrix(
  d: DiffDesign,
  eff: EffectiveParams,
): TransferMatrixResult {
  const net = buildDifferentialNetlist(d, eff);

  // 1. Pure DM excitation: in1 = +0.5, in2 = -0.5 (vid = 1, vicm = 0)
  const dmSol = solveNetworkWithSources(
    net,
    { in1: { re: 0.5, im: 0 }, in2: { re: -0.5, im: 0 } },
    {},
    0,
  );
  // 2. Pure CM excitation: in1 = +1, in2 = +1 (vid = 0, vicm = 1)
  const cmSol = solveNetworkWithSources(
    net,
    { in1: { re: 1, im: 0 }, in2: { re: 1, im: 0 } },
    {},
    0,
  );

  if (!dmSol || !cmSol) {
    return {
      status: "unbounded",
      reason:
        "输出节点对交流地电导为零（例如纯理想电流源负载且关闭沟道长度调制 ro），理想小信号增益无界。请启用有限 ro 或切换有限负载。",
      aDmDm: null,
      aCmDm: null,
      aDmCm: null,
      aCmCm: null,
      avSe1Dm: null,
      avSe2Dm: null,
      avSe1Cm: null,
      avSe2Cm: null,
      vpOverVcm: null,
      vpOverVid: null,
      routHalf: Infinity,
      routSe1: Infinity,
      routSe2: Infinity,
      routDm: Infinity,
      gmBranchDiff: null,
      gmPortNorton: null,
      cmrrDiff: null,
      cmrrDiffDb: null,
      cmrrSe: null,
      cmrrSeDb: null,
    };
  }

  const vout1Dm = dmSol.out1?.re ?? 0;
  const vout2Dm = dmSol.out2?.re ?? 0;
  const vout1Cm = cmSol.out1?.re ?? 0;
  const vout2Cm = cmSol.out2?.re ?? 0;

  const symmetric =
    eff.gm1 === eff.gm2 &&
    eff.gmb1 === eff.gmb2 &&
    eff.ro1 === eff.ro2 &&
    (d.load !== "resistor" || eff.rd1 === eff.rd2);
  const aDmDm = cleanZero(vout1Dm - vout2Dm);
  const aDmCm = symmetric ? 0 : cleanZero(0.5 * (vout1Dm + vout2Dm));
  const aCmDm = symmetric ? 0 : cleanZero(vout1Cm - vout2Cm);
  const aCmCm =
    symmetric && eff.rss === Infinity && d.degenTopo === "classic"
      ? 0
      : cleanZero(0.5 * (vout1Cm + vout2Cm));

  const vpNode = (sol: Record<string, Complex>) => {
    if ("vp" in sol) return sol.vp.re;
    if ("s1" in sol && "s2" in sol) return 0.5 * (sol.s1.re + sol.s2.re);
    return 0;
  };
  const vpOverVid = symmetric ? 0 : cleanZero(vpNode(dmSol));
  const vpOverVcm = cleanZero(vpNode(cmSol));

  // 3. Output Impedances with inputs grounded (in1 = in2 = 0)
  const se1Sol = solveNetworkWithSources(
    net,
    { in1: C0, in2: C0 },
    { out1: { re: 1, im: 0 } },
    0,
  );
  const se2Sol = solveNetworkWithSources(
    net,
    { in1: C0, in2: C0 },
    { out2: { re: 1, im: 0 } },
    0,
  );
  const dmPortSol = solveNetworkWithSources(
    net,
    { in1: C0, in2: C0 },
    { out1: { re: 1, im: 0 }, out2: { re: -1, im: 0 } },
    0,
  );

  const routSe1 = se1Sol ? se1Sol.out1.re : Infinity;
  const routSe2 = se2Sol ? se2Sol.out2.re : Infinity;
  const routDm = dmPortSol ? dmPortSol.out1.re - dmPortSol.out2.re : Infinity;

  // 4. Short-circuit differential transconductance:
  // Short out1 = 0, out2 = 0 with vid = 1 (in1 = +0.5, in2 = -0.5), measure branch currents flowing INTO out1/out2.
  const scSol = solveNetworkWithSources(
    net,
    { in1: { re: 0.5, im: 0 }, in2: { re: -0.5, im: 0 }, out1: C0, out2: C0 },
    {},
    0,
  );
  let gmBranchDiff: number | null = null;
  if (scSol) {
    // Sum drain current of transistors whose drain is out1 / out2 (excluding load devices connected to AC GND at gate=0/out)
    // Equivalent & exact: i_sc(out1) is total current leaving node out1 into the shorted ground via the driving network:
    // Because out1=0, load branches from out1 to 0 carry 0 current! Only internal/input-driven devices deliver current to out1!
    const currentIntoShort = (target: string) => {
      let iOut = 0;
      for (const m of net.mos) {
        if (m.d !== target && m.s !== target) continue;
        const vg = scSol[m.g]?.re ?? 0;
        const vd = scSol[m.d]?.re ?? 0;
        const vs = scSol[m.s]?.re ?? 0;
        const vb = scSol[m.b]?.re ?? 0;
        const id = m.gm * (vg - vs) + m.gmb * (vb - vs) + m.gds * (vd - vs);
        if (m.d === target) iOut += id;
        if (m.s === target) iOut -= id;
      }
      for (const br of net.branches) {
        if (br.a !== target && br.b !== target) continue;
        const va = scSol[br.a]?.re ?? 0;
        const vb = scSol[br.b]?.re ?? 0;
        const ib = br.g * (va - vb);
        if (br.a === target) iOut += ib;
        if (br.b === target) iOut -= ib;
      }
      return iOut;
    };
    const i1 = currentIntoShort("out1");
    const i2 = currentIntoShort("out2");
    gmBranchDiff = cleanZero(i1 - i2);
  }
  const gmPortNorton = routDm > 0 ? -aDmDm / routDm : null;

  // 5. CMRR (Full-Differential & Single-Ended strictly separated!)
  const cmrrDiff = aCmDm === 0 ? Infinity : Math.abs(aDmDm / aCmDm);
  const cmrrDiffDb =
    cmrrDiff === Infinity
      ? Infinity
      : cmrrDiff > 0
        ? 20 * Math.log10(cmrrDiff)
        : -Infinity;

  const cmrrSe = vout1Cm === 0 ? Infinity : Math.abs(vout1Dm / vout1Cm);
  const cmrrSeDb =
    cmrrSe === Infinity
      ? Infinity
      : cmrrSe > 0
        ? 20 * Math.log10(cmrrSe)
        : -Infinity;

  return {
    status: "ok",
    internal: {
      vx: dmSol.vx1?.re ?? vout1Dm,
      vy: dmSol.vp1?.re ?? vout1Dm,
      rCommon:
        se1Sol && se2Sol
          ? (se1Sol.out1.re +
              se2Sol.out1.re +
              se1Sol.out2.re +
              se2Sol.out2.re) /
            2
          : Infinity,
    },
    aDmDm,
    aCmDm,
    aDmCm,
    aCmCm,
    avSe1Dm: cleanZero(vout1Dm),
    avSe2Dm: cleanZero(vout2Dm),
    avSe1Cm: cleanZero(vout1Cm),
    avSe2Cm: cleanZero(vout2Cm),
    vpOverVcm,
    vpOverVid,
    routHalf: routDm / 2,
    routSe1,
    routSe2,
    routDm,
    gmBranchDiff,
    gmPortNorton,
    cmrrDiff,
    cmrrDiffDb,
    cmrrSe,
    cmrrSeDb,
  };
}

/**
 * Evaluates simplified high-frequency response with tail parasitic capacitance CP
 * across logarithmic frequency sweep (1 kHz to 10 GHz).
 */
export function sweepTailFrequencyResponse(
  d: DiffDesign,
  eff: EffectiveParams,
  points = 56,
  probeHz?: number,
): FreqPoint[] {
  const net = buildDifferentialNetlist(d, eff);
  const out: FreqPoint[] = [];
  const fMin = 1e4; // 10 kHz
  const fMax = 1e10; // 10 GHz
  for (let i = 0; i < points; i++) {
    const frac = i / (points - 1);
    const freqHz = probeHz ?? fMin * Math.pow(fMax / fMin, frac);
    const omega = 2 * Math.PI * freqHz;

    const dmSol = solveNetworkWithSources(
      net,
      { in1: { re: 0.5, im: 0 }, in2: { re: -0.5, im: 0 } },
      {},
      omega,
    );
    const cmSol = solveNetworkWithSources(
      net,
      { in1: { re: 1, im: 0 }, in2: { re: 1, im: 0 } },
      {},
      omega,
    );

    const aDmMag = dmSol ? cAbs(cSub(dmSol.out1, dmSol.out2)) : 0;
    const aCmCmMag = cmSol ? 0.5 * cAbs(cAdd(cmSol.out1, cmSol.out2)) : 0;
    const aCmDmMag = cmSol ? cAbs(cSub(cmSol.out1, cmSol.out2)) : 0;

    const gTail = cond(eff.rss);
    const zssMag = 1 / Math.hypot(gTail, omega * eff.cp);

    const toDb = (m: number) => (m > 1e-13 ? 20 * Math.log10(m) : -Infinity);
    const sym =
      eff.gm1 === eff.gm2 &&
      eff.gmb1 === eff.gmb2 &&
      eff.ro1 === eff.ro2 &&
      (d.load !== "resistor" || eff.rd1 === eff.rd2);
    const cmrrDb =
      !dmSol || !cmSol || !aDmMag
        ? null
        : sym || aCmDmMag < 1e-13
          ? Infinity
          : 20 * Math.log10(aDmMag / aCmDmMag);

    out.push({
      freqHz,
      logF: Math.log10(freqHz),
      aDmDb: toDb(aDmMag),
      aCmCmDb: toDb(aCmCmMag),
      aCmDmDb: cmrrDb === Infinity ? -Infinity : toDb(aCmDmMag),
      cmrrDb,
      zssMag,
    });
  }
  return out;
}
