import {
  abs,
  at,
  bode,
  c,
  db,
  dc,
  div,
  eng as E,
  factor,
  grid,
  metrics,
  par,
  powerDb,
  TAU,
  tf,
  type BodeResponse,
  type TransferFunction as TF,
} from "./math";
import {
  cascade,
  cascode,
  commonGate,
  commonSource,
  differential,
  element,
  follower,
  miller,
  ota,
  patchSweep,
  rc,
  type Params,
  type FrequencyPatch,
} from "./frequency";
import {
  gateEquivalent,
  budget,
  enbw,
  integrate,
  ktc,
  mosThermal,
  rcVariance,
  sources,
  spectrum,
  statistics,
  thermal,
} from "./noise";
import {
  bodePlot,
  line,
  result,
  type Result,
  type Plot,
  type Readout,
} from "./catalog";
import {
  convert,
  distortion,
  feedback,
  nonlinear,
  pairs,
  stabilityAPI,
  stepResponse,
  type TwoPortNetwork,
} from "./feedback";
const Hz = (x: number) => E(x, "Hz"),
  O = (x: number) => E(x, "Ω"),
  V = (x: number) => E(x, "V"),
  F = (x: number) => E(x, "F"),
  dB = (x: number) => E(x, "dB"),
  S = (x: number) => E(x, "S");
const sweep = (f: number[], h: TF) => bode(f, (x) => at(h, x));
function addRoots(r: Result, h: TF, nodes: string[] = [], index?: number) {
  const z = factor(h);
  for (const pole of [true, false]) {
    const list = (pole ? z.poles : z.zeros).sort((a, b) => abs(a) - abs(b));
    list.forEach((v, i) =>
      r.roots.push({ ...v, pole, index, node: pole ? nodes[i] : nodes[0] }),
    );
  }
}
function measures(r: Result, b: BodeResponse, a: number) {
  const m = metrics(b, a);
  r.metrics.push(
    ["A₀", E(a)],
    ["−3 dB", Hz(m.bw)],
    ["Unity", b.mag.every((v) => v === 0) ? "全频带" : Hz(m.unity[0])],
    ["|A₀| × BW", Hz(m.gbw)],
  );
  if (m.unity.length > 1)
    r.notes.push("0 dB 交点 " + m.unity.map(Hz).join(" · "));
}
function range(rs: number[]) {
  const x = rs.filter((n) => n > 0 && Number.isFinite(n));
  // Include actual break frequencies in the grid so a selected root reads at its own frequency.
  const samples = grid(
    Math.min(10, ...x.map((v) => v / 100)),
    Math.max(1e8, ...x.map((v) => v * 100)),
    481,
  );
  return [...new Set([...samples, ...x])]
    .sort((a, b) => a - b)
    .filter((v, i, a) => !i || v > a[i - 1] * (1 + 1e-12));
}
export function frequencyView(
  id: string,
  p: Params,
  ps: FrequencyPatch[],
  selected: number,
) {
  const r = result(),
    { gm, rd, rs, cl, gs, gd } = p;
  if (id === "pz") {
    const f = range(ps.map((v) => v.hz)),
      b = patchSweep(f, p.gain, ps),
      a = patchSweep(f, p.gain, ps, true);
    ps.forEach((v, i) => addRoots(r, element(v), [], i));
    const patches = ps.map(
      (v, i) =>
        [(v.pole ? "P" : "Z") + (i + 1), patchSweep(f, 1, [v])] as [
          string,
          BodeResponse,
        ],
    );
    r.plots.push(
      bodePlot(
        "合成响应",
        ["精确", b],
        ...(p.asym ? [["渐近", a] as [string, BodeResponse]] : []),
      ),
    );
    if (ps.length)
      r.plots.push(
        bodePlot("分项贡献", ...patches),
        bodePlot("选中项", patches[selected] ?? patches[0]),
      );
    const orig = ps.reduce((a, x) => a + (x.origin ? (x.pole ? -1 : 1) : 0), 0);
    measures(
      r,
      b,
      orig > 0
        ? 0
        : orig < 0
          ? Infinity
          : ps
              .filter((x) => x.origin)
              .reduce((g, z) => g * (z.pole ? z.hz : 1 / z.hz), p.gain),
    );
    if (ps.some((x) => x.origin))
      r.notes.push(
        "原点因子的 f₀ 是归一化参考频率。直流值由分子与分母的最低阶非零项确定。",
      );
    const slope = ps.reduce(
      (a, x) => a + (x.pole ? -20 : 20) * (x.pair ? 2 : 1),
      0,
    );
    r.metrics.push(
      ["高频斜率", E(slope, "dB/dec")],
      ["末端相位", E(b.angle.at(-1)!, "°")],
    );
    r.notes.push(
      "点选根可定位拐点，横向拖动改变频率。坐标按实部和虚部各自压缩，根位置另列 rad/s，圆圈为零点，叉号为极点。",
    );
    if (ps.some((x) => x.origin))
      r.formula = "A(s) = K · ∏ Hᵢ(s)   ·   原点因子用 s/ω";
    else
      r.formula =
        "A(s) = " +
        E(p.gain) +
        " · ∏ Hᵢ(s)    ·    " +
        ps.filter((x) => x.pole).length +
        " 极点因子 / " +
        ps.filter((x) => !x.pole).length +
        " 零点因子";
    if (ps.some((x) => x.pole && (x.right || x.origin)))
      r.warnings.push("含右半平面或虚轴极点，幅值相消不能保证内部稳定。");
    return r;
  }
  const cs = commonSource(p),
    sf = follower(p),
    cg = commonGate(p),
    cas = cascode(p),
    o = ota(p),
    gb = cascade(gm, rd, cl, p.stages);
  let h = cs.exact,
    nodes = ["G", "Y"],
    extra: [string, TF][] = [],
    name = "精确 KCL";
  if (id === "rc") {
    h = rc(rd, cl, !!p.high);
    nodes = ["Y"];
    name = p.high ? "高通" : "低通";
    r.formula = p.high ? "H(s) = sRC / (1 + sRC)" : undefined;
    r.metrics.push(["f꜀", Hz(1 / (TAU * rd * cl))], ["τ", E(rd * cl, "s")]);
  }
  if (id === "miller") {
    const { cin, cout } = miller(gd, p.local);
    // Unilateral controlled voltage through Rout with a bridge capacitor.
    h = tf([p.local, rd * gd], [1, gd * (rd + rs * (1 - p.local))]);
    const local = tf([p.local, rd * gd], [1, rd * gd]),
      f = range([1 / (TAU * gd * rd)]),
      v = f.map((x) => at(local, x));
    if (cout !== null)
      extra.push([
        "DC 米勒",
        tf(p.local, [1, rs * cin + rd * cout, rs * cin * rd * cout]),
      ]);
    r.metrics.push(
      ["Ci · DC", F(cin)],
      ["Co · DC", cout === null ? "未定义" : F(cout)],
    );
    r.plots.push({
      title: "等效电容",
      x: f,
      log: true,
      unit: "F",
      lines: [
        line(
          "Re Cᵢ",
          v.map((z) => gd * (1 - z.re)),
        ),
        line(
          "Re Cₒ",
          v.map((z) => (abs(z) > 1e-6 ? gd * (1 - div(c(1), z).re) : NaN)),
        ),
      ],
    });
    r.notes.push(
      "精确模型为受控电压源串 RD，跨接 Cgd。等效电容图只显示复数等效量的实部。",
    );
  }
  if (id === "cs") {
    const { b, a, ci, R } = cs;
    const all: [string, TF][] = [
      ["精确 KCL", h],
      ["Miller", cs.approx],
      ["主极点", cs.dominant],
    ];
    [name, h] = all[p.method];
    extra = all.filter((_, i) => i !== p.method);
    nodes = rs * ci > R * (gd + cl + p.dbCap) ? ["G", "Y"] : ["Y", "G"];
    r.metrics.push(
      ["R", O(R)],
      ["Ci", F(ci)],
      ["RHP 零点", gd ? Hz(gm / gd / TAU) : "无"],
      ["b² / 4a", E((b * b) / (4 * a))],
    );
    r.notes.push(
      "b = RS[Cgs + (1+gₘR)Cgd] + R(Cgd+Co) = " + E(b, "s"),
      "a = RSR(CgsCgd+CgsCo+CgdCo) = " + E(a) + " s²",
      "估算 fp₁ " +
        Hz(1 / (TAU * b)) +
        " · fp₂ " +
        (a ? Hz(b / a / TAU) : "无"),
    );
    if (p.method === 1) r.formula = "A₀ / [(1+sRS Ci)(1+sR Co,eff)]";
    if (p.method === 2) r.formula = "A₀ / (1+bs)";
    if (p.method === 2 && b * b < 40 * a)
      r.warnings.push("极点分离不足，主极点近似误差可能较大。");
  }
  if (id === "sf") {
    h = sf.exact;
    nodes = ["S", "G"];
    name = "跟随器";
    const f = range([gm / gs / TAU, 1 / (TAU * rs * gs)]),
      Z = sweep(f, sf.zout),
      I = sweep(f, sf.zin);
    r.plots.push(bodePlot("阻抗 · dBΩ", ["Zout", Z], ["Zin", I]));
    r.metrics.push(
      ["Zout · 低频", O(1 / gm)],
      ["Zout · 高频", O(gs ? rs : 1 / gm)],
      ["LHP 零点", gs ? Hz(gm / gs / TAU) : "无"],
      [
        "Zout 类型",
        !gs ? "纯阻" : rs > 1 / gm ? "感性" : rs < 1 / gm ? "容性" : "相消",
      ],
    );
    r.notes.push(
      "Zout = (1+sRS Cgs)/(gₘ+sCgs)",
      "D(s) = gₘ+s(gₘRS Cgd+CL+Cgs)+s²RS(CL Cgd+Cgd Cgs+Cgs CL)",
    );
  }
  if (id === "cg") {
    h = cg.exact;
    nodes = cg.X > cg.Y ? ["S", "Y"] : ["Y", "S"];
    name = "两节点";
    r.metrics.push(
      ["Rin", O(1 / (gm + p.gmb))],
      ["fX", Hz(1 / (TAU * cg.X))],
      ["fY", Hz(1 / (TAU * cg.Y))],
    );
  }
  if (id === "cas") {
    h = p.approx ? cas.approx : cas.exact;
    name = p.approx ? "三极点" : "三节点 KCL";
    extra = [
      [p.approx ? "KCL" : "三极点", p.approx ? cas.exact : cas.approx],
      ["CS", cs.exact],
      ["X / G", cas.local],
    ];
    nodes = [
      ["G", rs * cas.ci],
      ["X", cas.tx],
      ["Y", cas.ty],
    ]
      .sort((a, b) => +b[1] - +a[1])
      .map((v) => String(v[0]));
    r.metrics.push(
      ["X / G", E(dc(cas.local))],
      ["Ci · Cas", F(cas.ci)],
      ["Ci · CS", F(cs.ci)],
      ["A₀ · CS", E(cs.g)],
    );
    r.table = [
      ["近似节点", "CS", "Cascode"],
      ["G", Hz(1 / (TAU * rs * cs.ci)), Hz(1 / (TAU * rs * cas.ci))],
      ["X", "—", Hz(1 / (TAU * cas.tx))],
      ["Y", Hz(1 / (TAU * cs.R * (gd + p.dbCap + cl))), Hz(1 / (TAU * cas.ty))],
    ];
  }
  if (id === "ota") {
    h = o.exact;
    name = "矢量和";
    extra = [
      ["快", o.fast],
      ["慢", o.slow],
      ["镜像修正", o.mirror],
    ];
    nodes = o.R * cl > o.t ? ["Y", "F"] : ["F", "Y"];
    r.metrics.push(["f₂ · F", Hz(1 / TAU / o.t)], ["零点", Hz(2 / TAU / o.t)]);
  }
  if (id === "gbw") {
    h = gb.exact;
    name = p.stages + " 级";
    extra = [["单级", tf(gm * rd, [1, rd * cl])]];
    r.metrics.push(
      ["单级 GBW", Hz(gb.gbw)],
      ["单级 BW", Hz(gb.single)],
      ["带宽比", E(gb.ratio)],
      ["级数", E(p.stages)],
    );
  }
  if (id === "diff") {
    const d = differential(p),
      f = range([1 / (TAU * p.cp * p.rss), 1 / (TAU * rd * cl)]),
      dm = bode(f, (x) => d.response(x)),
      cm = bode(f, (x) => d.response(x, true)),
      cmrr = dm.mag.map((v, i) => (p.mis ? v - cm.mag[i] : Infinity));
    r.plots.push(
      bodePlot(
        "传输矩阵",
        ["DM → DM", dm],
        ["CM → DM", cm],
        ["半电路", sweep(f, d.half)],
      ),
      {
        title: "CMRR",
        x: f,
        log: true,
        unit: "dB",
        lines: [line("CMRR", cmrr)],
        bottom: [
          line(
            "|Zss|",
            f.map((x) => abs(at(d.zss, x))),
          ),
        ],
        bottomUnit: "Ω",
      },
    );
    r.metrics.push(["CMRR · 低频", dB(cmrr[0])], ["高频端", dB(cmrr.at(-1)!)]);
    measures(r, dm, d.response(0).re);
    addRoots(r, d.half, ["Y"]);
    addRoots(r, d.zss, ["P"]);
    r.notes.push("根图标出半电路与尾阻抗的极点。");
    return r;
  }
  if (id === "gbw")
    r.roots = Array.from({ length: p.stages }, () => ({
      ...c(-1 / (rd * cl)),
      pole: true,
      node: "Y",
    }));
  else addRoots(r, h, nodes);
  const f = range([
      ...r.roots.map((x) => abs(x) / TAU),
      ...(id === "gbw" ? [gb.gbw] : []),
    ]),
    b = sweep(f, h);
  r.plots.unshift(
    bodePlot(
      "Bode",
      [name, b],
      ...extra.map(([n, t]) => [n, sweep(f, t)] as [string, BodeResponse]),
    ),
  );
  if (id === "cs") {
    const exact = sweep(f, cs.exact),
      error = (t: TF) => sweep(f, t).mag.map((v, i) => v - exact.mag[i]);
    r.plots.push({
      title: "幅值误差",
      unit: "dB",
      x: f,
      log: true,
      lines: [
        line("Miller", error(cs.approx)),
        line("主极点", error(cs.dominant)),
      ],
    });
  }
  if (id === "sf") {
    const x = grid(
      0,
      8 / Math.min(...r.roots.filter((z) => z.pole).map((v) => Math.abs(v.re))),
      480,
      false,
    );
    const y = stepResponse(h, x);
    if (y.every(Number.isFinite))
      r.plots.push({
        title: "阶跃",
        x,
        xunit: "s",
        unit: "V",
        lines: [line("1 V 阶跃", y)],
      });
  }
  measures(r, b, dc(h));
  if (id === "rc" && p.high)
    r.metrics.splice(-3, 1, ["−3 dB · 通带", Hz(1 / (TAU * rd * cl))]);
  if (r.roots.some((x) => x.pole && x.re >= 0))
    r.warnings.push("存在非左半平面极点。");
  return r;
}

export function noiseView(id: string, raw: Params) {
  const r = result(),
    p = { ...raw };
  if (id === "stats") {
    const q = statistics(p.seed, p.rho, p.sigma, p.fs, !!p.pink),
      x = q.sum.slice(0, 256).map((_, i) => i / p.fs),
      ny = p.fs / 2;
    const spec = q.f.map((f) =>
      p.pink ? q.theory ** 2 / f / Math.log(2048) : q.theory ** 2 / ny,
    );
    r.plots.push(
      {
        title: "时域",
        x,
        xunit: "s",
        unit: "V",
        lines: [
          line("叠加", q.sum.slice(0, x.length)),
          line("A", q.a.slice(0, x.length)),
          line("B", q.b.slice(0, x.length)),
        ],
      },
      {
        title: "直方图",
        x: q.bins.map((_, i) => ((i - 20) * p.sigma) / 3),
        xunit: "V",
        unit: "次",
        lines: [line("计数", q.bins, false, true)],
      },
      {
        title: "FFT / PSD",
        x: q.f,
        unit: "dB",
        log: true,
        lines: [
          line("估计", q.psd.map(powerDb)),
          line("理论" + (p.pink ? "近似" : ""), spec.map(powerDb)),
        ],
      },
    );
    r.metrics.push(
      ["实测 RMS", V(q.rms)],
      ["理论 RMS", V(q.theory)],
      ["均值", V(q.mean)],
      ["方差 · V²", E(q.variance)],
      ["Nyquist", Hz(ny)],
      ["Δf", Hz(q.f[0])],
    );
    r.labels = ["A · " + V(p.sigma), "B · " + V(p.sigma), "Σ · " + V(q.rms)];
    r.notes.push("N = 4096，时域显示前 256 点。PSD 参考 1 V²/Hz，省略直流点。");
    return r;
  }
  if (id === "mos") {
    if (p.bias) p.gm = (2 * p.id) / p.ov;
    else p.id = (p.gm * p.ov) / 2;
  }
  if (id === "trade") {
    p.gm *= p.m;
    p.id *= p.m;
    p.rd /= p.m;
    p.w *= p.m;
  }
  const { gm, low, highF, rd, cl, temp: T, gamma } = p;
  const { src, gain, unit, links, corner } = sources(id, p),
    fc = 1 / (TAU * rd * cl),
    pink = src.some((s) => s.kind === "flicker");
  if (low >= highF || (low <= 0 && pink)) {
    r.warnings.push("请设置 fH > fL，含 1/f 的频谱必须从正频率积分。");
    return r;
  }
  const f = grid(low || Math.min(1e-6, highF * 1e-10), highF, 321);
  if (!low) f.unshift(0);
  const rows = f.map((x) => spectrum(src, x, links)),
    summary = budget(src, f, rows),
    out = rows.map((q) => q.total),
    input = rows.map((q, i) => q.total / abs(gain(f[i])) ** 2),
    ri = Math.sqrt(integrate(f, input)),
    ro = summary.rms,
    r0 = ro / abs(gain(0));
  const contributions = src.map((s, j) =>
    line(
      s.device,
      rows.map((q) => powerDb(q.parts[j])),
    ),
  );
  if (links.length)
    contributions.push(
      line(
        "|交叉项|",
        rows.map((q) => powerDb(Math.abs(q.cross))),
      ),
    );
  const traces = [line("总计", out.map(powerDb), true), ...contributions];
  const keep = (v: number[]) => (low ? v : v.slice(1)),
    spec = (title: string, unit: string, lines: Plot["lines"]): Plot => ({
      title,
      x: keep(f),
      log: true,
      unit,
      lines: lines.map((t) => ({ ...t, y: keep(t.y) })),
    });
  r.plots.push(
    spec("PSD · dB", "dB", traces),
    spec("ASD", unit + "/√Hz", [
      line("输出", out.map(Math.sqrt), true),
      ...(id === "resistor" ? [] : [line("输入折算", input.map(Math.sqrt))]),
    ]),
    spec("输入折算", "dB", [
      line("逐频折算", input.map(powerDb)),
      line("输出", out.map(powerDb)),
    ]),
  );
  r.parts = summary.contributions.map(({ source, variance, share }, i) => ({
    name: source.device,
    value: Math.sqrt(variance),
    share,
    input: Math.sqrt(
      integrate(
        f,
        rows.map((q, j) => q.parts[i] / abs(gain(f[j])) ** 2),
      ),
    ),
  }));
  if (links.length)
    r.notes.push(
      "交叉谱积分 " +
        E(summary.cross) +
        " " +
        unit +
        "²。分项占比未分摊交叉项。",
    );
  r.metrics.push(
    ["输出 RMS", E(ro, unit)],
    ["逐频折算", E(ri, unit)],
    ["RMS / |A₀|", E(r0, unit)],
    ["SNR · 输出", dB(db(p.sig / ro))],
  );
  r.metrics.push(["预算占用", E((ro / p.budget) * 100, "%")]);
  if (ro > p.budget)
    r.warnings.push("输出 RMS 超过预算 " + E(ro - p.budget, unit));
  r.notes.push(
    "PSD 以 1 " +
      unit +
      "²/Hz 为参考。按线性频率对单边谱积分。信号与预算均取输出端 RMS。",
  );
  if (id === "resistor") {
    r.metrics.unshift(
      ["√Sv", E(Math.sqrt(thermal(T, rd)), "V/√Hz")],
      ["√Si", E(Math.sqrt(thermal(T, 1 / rd)), "A/√Hz")],
    );
  }
  if (id === "ktc" || id === "enbw") {
    const q = ktc(T, cl),
      bn = enbw(fc),
      x = grid(0, 6 * fc, 401, false),
      s = id === "ktc" ? thermal(T, rd) : 1;
    r.metrics.unshift(["截止频率", Hz(fc)], ["ENBW", Hz(bn)]);
    r.plots.unshift({
      title: "线性面积",
      x,
      xunit: "Hz",
      unit: id === "ktc" ? "V²/Hz" : "",
      lines: [
        line(
          "低通",
          x.map((f) => s / (1 + (f / fc) ** 2)),
          true,
        ),
        line(
          "等面积矩形",
          x.map((f) => (f < bn ? s : 0)),
        ),
      ],
    });
    r.notes.push("面积视图截取 0 至 6fc，矩形按全频带面积计算。");
    if (id === "ktc")
      r.metrics.unshift(
        ["平衡 RMS", V(q)],
        ["采样后", V(q * Math.sqrt(-Math.expm1((-2 * p.sample) / rd / cl)))],
        ["带内解析", V(Math.sqrt(rcVariance(T, rd, cl, low, highF)))],
      );
  }
  if (id === "mos" || id === "flicker") {
    if (id === "mos" && p.flickerOn) {
      r.formula = "Sv = 4kTγ / gₘ + K / (Cox WL f)";
      r.notes.push(
        "热噪声和闪烁噪声按单边 PSD 相加。在 gₘ 不变时，W、L 各增至两倍，面积扩大四倍，闪烁噪声 PSD 降为原来的四分之一。",
      );
    }
    r.metrics.unshift(
      ["拐角频率", id === "mos" && !p.flickerOn ? "未叠加" : Hz(corner)],
      ["Cox WL", F(p.cox * p.w * p.l)],
      ["√Si · 热", E(Math.sqrt(thermal(T, gamma * gm)), "A/√Hz")],
      ["√Sv · 热", E(Math.sqrt(mosThermal(T, gamma, gm)), "V/√Hz")],
      ["gₘ", S(gm)],
      ["ID", E(p.id, "A")],
    );
  }
  if (id === "mirrorNoise")
    r.metrics.unshift(
      ["gₘ₂", S(gm * p.ratio)],
      ["τB", E((p.rb + 1 / gm) * p.cb, "s")],
    );
  if (id === "single" && p.amp === 4) {
    const n = gateEquivalent(p, f[0]);
    r.metrics.unshift(
      ["√Si · CG", E(Math.sqrt(n.i), "A/√Hz")],
      ["ρ · fL", E(n.rho)],
    );
    r.plots.push(
      spec("CG · 源阻抗", "V/√Hz", [
        line(
          "含互谱与 Zs",
          f.map((v) => Math.sqrt(gateEquivalent(p, v).total)),
        ),
        line(
          "短路输入",
          f.map((v) => Math.sqrt(gateEquivalent(p, v).v)),
        ),
      ]),
    );
    r.notes.push(
      "CG 电流取流入放大器为正。输入等效电流来自 RD，与输入电压噪声相关。源阻抗视图加入 2 Re(Zs) Svi，主读数仍取零源阻抗。",
    );
  }
  if (id === "single" && p.amp === 5) {
    const D = 1 + (p.gm2 + p.gmb) * p.ro + p.ro / p.ro2;
    r.metrics.unshift(
      ["D · 上管", E(D)],
      ["短路 · A²/Hz", E(thermal(T, gamma * p.gm2) / D ** 2)],
    );
  }
  if (id === "trade") {
    const x = grid(0.1, 10, 121),
      y = x.map((m) => ri * Math.sqrt(p.m / m));
    r.plots.unshift({
      title: "功耗权衡",
      x: x.map((m) => m * raw.id * p.vdd),
      xunit: "W",
      unit: "V",
      lines: [line("输入 RMS", y)],
    });
    r.metrics.unshift(
      ["功耗", E(p.vdd * p.id, "W")],
      ["面积 · µm²", E(p.w * p.l * 1e12)],
      ["Cox WL", F(p.cox * p.w * p.l)],
      ["BW · 外接 CL", Hz(fc)],
      ["低频增益", E(-gm * rd)],
    );
  }
  return r;
}
const forms = Object.keys(pairs) as TwoPortNetwork["type"][];
export const matrixUnits = (type: number) =>
  [
    ["Ω", "Ω", "Ω", "Ω"],
    ["S", "S", "S", "S"],
    ["Ω", "", "", "S"],
    ["S", "", "", "Ω"],
  ][type];
export function twoPortView(p: Params) {
  const r = result(),
    port: TwoPortNetwork = {
      type: forms[p.basis],
      m: [p.m11, p.m12, p.m21, p.m22],
    },
    t = forms[p.form],
    m = convert(port, t),
    [a, b, x, y] = pairs[t],
    u = matrixUnits(p.form);
  r.formula = "[ " + x + ", " + y + " ]ᵀ = " + t + " [ " + a + ", " + b + " ]ᵀ";
  r.labels = [
    p.test ? a : b,
    (p.test ? a : b).startsWith("V") ? "短路" : "开路",
    p.test ? b : a,
  ];
  if (!m) {
    r.warnings.push("目标自变量不独立，矩阵奇异，无法转换。");
    return r;
  }
  r.table = [
    ["输出", a, b],
    [x, E(m[0], u[0]), E(m[1], u[1])],
    [y, E(m[2], u[2]), E(m[3], u[3])],
  ];
  r.metrics.push(
    ...m.map(
      (v, i) =>
        [t + (i < 2 ? "1" : "2") + ((i % 2) + 1), E(v, u[i])] as Readout,
    ),
  );
  const v = grid(-1, 1, 101, false),
    unit = (z: string) => (z.startsWith("V") ? "V" : "A");
  r.plots.push({
    title: "端口测试",
    x: v,
    xunit: unit(p.test ? b : a),
    unit: unit(x),
    lines: [
      line(
        x,
        v.map((s) => s * m[p.test]),
      ),
    ],
    bottom: [
      line(
        y,
        v.map((s) => s * m[2 + p.test]),
      ),
    ],
    bottomUnit: unit(y),
  });
  return r;
}
export function feedbackView(id: string, p: Params) {
  if (id === "two") return twoPortView(p);
  const r = result(),
    q = feedback(id, p),
    { a0: a, beta: b, cl, D, type, port } = q,
    { rail, x, gm, rs, temp: T, gamma } = p;
  const iu = type[1] === "V" ? "V" : "A",
    ou = type[0] === "V" ? "V" : "A",
    gu = ou === iu ? ou + "/" + iu : iu === "V" ? "S" : "Ω";
  const f = range([
      ...q.poles.map((z) => abs(z) / TAU),
      p.fp * Math.max(1, Math.abs(a * b)),
    ]),
    api = stabilityAPI(q, f),
    open = sweep(f, q.A),
    closed = sweep(f, q.closed),
    loop = sweep(f, q.T),
    bw = metrics(closed, cl);
  const stable = q.status === "LHP · 稳定";
  const output = D ? cl * x : NaN,
    error = D ? x / D : NaN,
    ret = b * output;
  r.labels = [
    E(x, iu),
    E(error, iu),
    E(output, ou),
    E(ret, iu),
    E(a, gu),
    E(b, gu === "Ω" ? "S" : gu === "S" ? "Ω" : ""),
  ];
  r.metrics.push(
    ["A꜀ₗ", D ? E(cl, gu) : "奇异"],
    ["D", E(D)],
    ["T₀", E(a * b)],
    ["1 / D", E(100 / D, "%")],
  );
  if (!stable) {
    r.warnings.push(q.status + "，线性稳态预测无效。");
  }
  r.plots.push(
    bodePlot("开环 / 闭环", ["闭环", closed], ["开环", open]),
    bodePlot("环路增益", ["T", loop], ["1/D", sweep(f, q.error)]),
  );
  addRoots(r, q.closed, ["Y", "F"]);
  r.notes.push(
    "环路 0 dB 交越 " +
      (api.gainCrossovers.map(Hz).join(" / ") || "无") +
      " · −180° 交越 " +
      (api.phaseCrossovers.map(Hz).join(" / ") || "无"),
    "闭环 " +
      q.status +
      "。PM " +
      (api.phaseMargins.map((v) => E(v, "°")).join(" / ") || "无交越") +
      "，GM " +
      (api.gainMargins.map(dB).join(" / ") || "无交越") +
      "。多交越、开环不稳定及多环路需进一步分析。",
    "特征多项式升幂系数 " + q.char.map((x) => E(x)).join(" · "),
  );
  if (id === "loop" || id === "topology" || id === "loading") {
    r.metrics.push(["Zin · CL", O(port.rin)], ["Zout · CL", O(port.rout)]);
    if (id === "loop" && p.sign)
      r.formula = "A꜀ₗ = A / (1 − Aβ)    ·    Y = A(X + βY)";
    if (id === "loop")
      r.metrics.push(["1 / β", b ? E(1 / b) : "—"], ["误差 E", V(error)]);
    if (id === "topology") {
      r.notes.push(
        "用输入端和输出端各自的 1 V 测试源读出电流。端口测试保持另一端的独立信号为零。",
      );
      const v = grid(0, 1, 151, false);
      r.plots.unshift({
        title: "1 V 端口测试",
        x: v,
        xunit: "V",
        unit: "A",
        lines: [
          line(
            "Iin · 闭环",
            v.map((t) => t / port.rin),
          ),
          line(
            "开环",
            v.map((t) => t / p.rin),
          ),
        ],
        bottom: [
          line(
            "Iout · 闭环",
            v.map((t) => t / port.rout),
          ),
          line(
            "开环",
            v.map((t) => t / p.rout),
          ),
        ],
        bottomUnit: "A",
      });
      r.formula =
        type +
        "    Rin " +
        (p.ret ? "÷" : "×") +
        " D    ·    Rout " +
        (p.sense ? "×" : "÷") +
        " D";
    }
    if (id === "loading") {
      const ideal = p.a / (1 + p.a * b);
      r.metrics.unshift(
        ["Lin", E(q.load.Lin)],
        ["Lout", E(q.load.Lout)],
        ["加载后 A", E(a)],
        ["忽略误差", E(100 * (ideal / cl - 1), "%")],
      );
      const ref = sweep(f, tf(p.a, [1 + p.a * b, 1 / (TAU * p.fp)]));
      r.plots[0].lines.push(line("无加载", ref.mag));
      r.plots[0].bottom?.push(line("无加载", ref.angle));
    }
  }
  if (id === "sensitivity") {
    const t =
        (1 + p.proc) * (1 + p.dg) * (1 + p.dr) * ((300 + p.dt) / 300) ** -1.5,
      z = 1 + p.dbeta,
      actual = (v: number) => (v * D) / (1 + a * b * v * z) - 1,
      u = grid(-0.9, 1, 201, false);
    r.metrics.unshift(
      ["ΔA", E(100 * (t - 1), "%")],
      ["ΔAcl", E(100 * actual(t), "%")],
      ["微分预测", E((100 * (t - 1 - a * b * p.dbeta)) / D, "%")],
      ["Sβ", E((-a * b) / D)],
    );
    r.plots.unshift({
      title: "有限扰动",
      x: u.map((v) => v * 100),
      xunit: "%",
      unit: "%",
      lines: [
        line(
          "ΔAcl",
          u.map((v) => 100 * actual(1 + v)),
        ),
        line(
          "微分",
          u.map((v) => (100 * (v - a * b * p.dbeta)) / D),
        ),
      ],
    });
  }
  if (id === "virtual") {
    const k = p.virtual === 2 ? -(1 - b) : 1,
      limit = (v: number) => Math.max(-rail, Math.min(rail, v * cl)),
      y = limit(x),
      e = k * x - b * y;
    r.labels = [V(x), V(e), V(y), V(p.virtual === 2 ? -e : b * y), E(a), E(b)];
    r.metrics.splice(0, 1, ["线性增益", E(cl)]);
    r.metrics.unshift(
      ["V+", V(p.virtual === 2 ? 0 : x)],
      ["V−", r.labels[3]],
      ["Vout", V(y)],
      ["差值", V(e)],
    );
    if (Math.abs(y) >= rail)
      r.warnings.push("输出已饱和，虚短和线性闭环增益失效。");
    const u = grid(-2 * rail, 2 * rail, 301, false);
    r.plots.unshift({
      title: "限幅",
      x: u,
      xunit: "V",
      unit: "V",
      lines: [
        line("输出", u.map(limit)),
        line(
          "误差",
          u.map((v) => k * v - b * limit(v)),
        ),
      ],
    });
  }
  if (id === "sensitivity")
    r.notes.push("图中横轴为开环相对变化量，读数按各工艺参数重新计算。");
  if (id === "band") {
    const m = metrics(open, a);
    r.metrics.unshift(
      ["开环 BW", Hz(m.bw)],
      ["闭环 BW", Hz(bw.bw)],
      ["开环 GBW", Hz(m.gbw)],
      ["闭环 GBW", Hz(bw.gbw)],
    );
    if (!p.multi) r.metrics.push(["τ · CL", E(1 / TAU / p.fp / D, "s")]);
    const t = grid(
        0,
        8 / Math.min(...q.poles.map((z) => Math.abs(z.re))),
        321,
        false,
      ),
      y = stepResponse(q.closed, t);
    if (y.every(Number.isFinite))
      r.plots.push({
        title: "阶跃 · 归一",
        x: t,
        xunit: "s",
        unit: "",
        lines: [
          line(
            "闭环",
            y.map((v) => v / cl),
          ),
          line(
            "开环",
            stepResponse(q.A, t).map((v) => v / a),
          ),
        ],
      });
    else r.warnings.push("极点跨度过大，请缩小两极点间距查看阶跃。");
  }
  if (id === "linearity" || id === "degen") {
    const de = id === "degen",
      L = de ? gm * p.ov : rail,
      X = de ? p.ov / 2 : x,
      u = grid(-2 * X, 2 * X, 401, false),
      op = distortion(X, a, 0, L),
      fb = distortion(X, a, b, L),
      q0 = nonlinear(X, a, b, L);
    const width = (b: number) => {
      const z = Math.sqrt((0.05 * (1 + a * b)) / (1 + 0.05 * a * b));
      return L * (Math.atanh(z) / a + b * z);
    };
    r.plots.unshift(
      {
        title: "静态传输",
        x: u,
        xunit: "V",
        unit: ou,
        lines: [
          line(
            "闭环",
            u.map((v) => nonlinear(v, a, b, L).y),
          ),
          line(
            "开环",
            u.map((v) => nonlinear(v, a, 0, L).y),
          ),
        ],
        bottom: [
          line(
            "局部增益",
            u.map((v) => nonlinear(v, a, b, L).gain),
          ),
        ],
        bottomUnit: gu,
      },
      {
        title: "谐波",
        x: grid(1, 15, 15, false),
        xunit: "次",
        unit: "dBc",
        lines: [
          line(
            "闭环",
            fb.bins.slice(0, 15).map((v) => db(v / fb.bins[0])),
            false,
            true,
          ),
          line(
            "开环",
            op.bins.slice(0, 15).map((v) => db(v / op.bins[0])),
          ),
        ],
      },
    );
    r.metrics.unshift(
      ["THD · OL", E(100 * op.thd, "%")],
      ["THD · CL", E(100 * fb.thd, "%")],
      ["5% · OL", V(width(0))],
      ["5% · CL", V(width(b))],
    );
    if (!de) {
      r.labels[2] = V(q0.y);
      r.labels[1] = V(X - b * q0.y);
      r.labels[3] = V(b * q0.y);
      r.metrics.push(["局部增益", E(q0.gain)]);
    }
    if (de) {
      const D = q.deg.D,
        z = mosThermal(T, gamma, gm);
      r.table = [
        ["参数", "无退化", "RS"],
        ["增益", E(-gm * par(p.rd, p.ro)), E(-cl * par(p.rd, port.rout))],
        ["Rout", O(p.ro), O(port.rout)],
        [
          "输入热噪声¹",
          E(Math.sqrt(z), "V/√Hz"),
          E(Math.sqrt(z + thermal(T, rs)), "V/√Hz"),
        ],
        ["余量消耗", "0 V", V(p.id * rs)],
      ];
      r.notes.push(
        "¹ 忽略体效应和 rₒ，仅计沟道和 RS。带宽图使用额外单极点示例。",
      );
      r.metrics.push(["理想 D", E(1 + gm * rs)], ["完整 D", E(D)]);
    }
  }
  if (id === "capacitive")
    r.metrics.unshift(
      ["理想增益", E(q.cap.ideal)],
      ["Noise Gain", E(q.cap.noiseGain)],
      ["β", E(b)],
      ["Zout · CL", O(port.rout)],
    );
  if (id === "fbNoise") {
    const n = Math.sqrt(q.noise),
      m = Math.sqrt(q.noise + q.network);
    r.plots.unshift({
      title: "噪声密度",
      x: f,
      log: true,
      unit: "V/√Hz",
      lines: [
        line(
          "输出 · CL",
          f.map((v) => m * abs(at(q.closed, v))),
        ),
        line(
          "输出 · OL",
          f.map((v) => n * abs(at(q.A, v))),
        ),
      ],
      bottom: [
        line(
          "输入 · CL",
          f.map(() => m),
        ),
        line(
          "输入 · OL",
          f.map(() => n),
        ),
      ],
      bottomUnit: "V/√Hz",
    });
    r.table = [
      ["参数", "开环", "闭环"],
      ["低频信号", V(x * a), V(x * cl)],
      ["SNR · 1 Hz", dB(db(x / n)), dB(db(x / m))],
      ["输入 ASD", E(n, "V/√Hz"), E(m, "V/√Hz")],
      ["ENBW", Hz(enbw(p.fp)), Hz(enbw(p.fp * D))],
      [
        "输出 RMS",
        V(n * a * Math.sqrt(enbw(p.fp))),
        V(m * cl * Math.sqrt(enbw(p.fp * D))),
      ],
    ];
  }
  if (id === "breaking" && p.broken) {
    r.labels = [
      E(0, iu),
      E(x, iu),
      E(x * a, ou),
      E(-x * a * b, iu),
      E(a),
      E(b),
    ];
    r.plots.reverse();
    r.metrics.unshift(["注入", r.labels[1]], ["返回", r.labels[3]]);
  }
  return r;
}
