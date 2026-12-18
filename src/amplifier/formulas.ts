import type {
  Design,
  FormulaAST,
  Expr,
  SmallSignalResult,
  Values,
} from "./types";
import { effective, loadG, analyze } from "./topologies";
import { conductance as g } from "./mna";
const num = (value: number): Expr => ({ kind: "number", value });
const s = (name: string, diff = false): Expr => ({
  kind: "symbol",
  name,
  diff,
});
const op =
  (kind: "div" | "sum" | "parallel" | "mul" | "neg") =>
  (...terms: (Expr | false)[]): Expr => {
    const args = terms.filter((a): a is Expr => !!a);
    return args.length === 1 && kind !== "neg" ? args[0] : { kind, args };
  };
const add = op("sum"),
  mul = op("mul"),
  neg = op("neg"),
  par = op("parallel"),
  div = op("div"),
  one = num(1);
const inv = (a: Expr) => div(one, a);
export function evaluate(
  e: Expr,
  v: Values,
  defs: Record<string, Expr>,
): number {
  if (e.kind === "number") return e.value;
  if (e.kind === "symbol")
    return defs[e.name]
      ? evaluate(defs[e.name], v, defs)
      : v[e.name as keyof Values];
  const a = e.args.map((k) => evaluate(k, v, defs));
  switch (e.kind) {
    case "neg":
      return -a[0];
    case "sum":
      return a.reduce((u, w) => u + w, 0);
    case "div":
      return a[0] / a[1];
    case "parallel":
      return 1 / a.reduce((u, w) => u + 1 / w, 0);
    case "mul":
      return a.reduce((u, w) => u * w, 1);
  }
}
export function formula(
  d: Design,
  res: SmallSignalResult = analyze(d),
): FormulaAST {
  const v = effective(d),
    defs: Record<string, Expr> = {};
  const gm = s("gm"),
    gm2 = s("gm2"),
    rd = s("rd"),
    ro = s("ro1", true),
    rs = s("rs", true),
    ro2 = s("ro2", true);
  const finite = Number.isFinite,
    ext = finite(v.rl) && s("rl", true),
    body = v.gmb > 0 && s("gmb", true);
  const go = finite(v.ro1) && inv(ro),
    go2 = finite(v.ro2) && inv(ro2);
  const k = add(gm, body, go);
  let load: Expr = rd;
  if (d.load === "diode") {
    defs.Zp = inv(add(s("gm2", true), go2));
    load = s("Zp", true);
  }
  if (d.load === "pmos") load = d.topology === "cascode" ? s("ro3", true) : ro2;
  if (d.load === "stack") {
    const a = s("ro3", true),
      b = s("ro4", true);
    defs.Rp = add(a, b, mul(s("gm3", true), a, b));
    load = s("Rp", true);
  }
  const drain = par(load, ext);
  let base: Expr,
    exact: Expr,
    approx: Expr,
    steps: string[],
    condition: string,
    insight: string,
    valid: boolean;
  const gd = g(v.ro1),
    h = g(v.rl) + loadG(d, v);
  switch (d.topology) {
    case "cs": {
      base = neg(mul(gm, rd));
      const has = v.rs > 0;
      if (has) defs.D = add(one, mul(k, rs));
      const D = s("D", true);
      const z = par(load, finite(v.ro1) && (has ? mul(ro, D) : ro), ext);
      exact = neg(has ? div(mul(gm, z), D) : mul(gm, z));
      const branch = par(d.load === "diode" ? inv(gm2) : load, ext);
      const strong = has && v.gm * v.rs >= 10;
      const numerator =
        d.load === "diode" && !ext ? div(gm, gm2) : mul(gm, branch);
      approx = neg(
        strong
          ? div(branch, rs)
          : has
            ? div(numerator, add(one, mul(gm, rs)))
            : numerator,
      );
      condition =
        (strong ? "gₘRₛ ≥ 10，" : "") +
        "rₒ₁D ≫ 负载，体效应可忽略" +
        (d.load === "diode" ? "，gₘ₂rₒ₂ ≫ 1" : "");
      valid =
        h > 0 &&
        gd <= 0.1 * h * (1 + v.gm * v.rs) &&
        (!has || v.gmb < 0.1 * v.gm) &&
        (d.load !== "diode" || v.gm2 * v.ro2 >= 10);
      steps = [
        "源端 KCL 给出 vₛ = i_d Rₛ。将 vgs = vin − vₛ 与 vds = vo − vₛ 代回漏电流。",
        "整理得 D i_d = gₘ vin + gds₁ vo，D = 1 + (gₘ + gₘᵦ + gds₁) Rₛ。",
        "输出 KCL 为 i_d + vo (G负载 + 1/RL) = 0。退化后的跨导为 gₘ/D，输出支路电阻为 rₒ₁D。",
      ];
      insight =
        "正向输入提高漏电流，输出电压随之下降。源极电压跟着升高，抵消部分栅源电压增量。" +
        (d.load === "diode"
          ? "栅漏短接，PMOS 呈现 1/(gₘ₂ + gds₂)。"
          : d.load === "pmos"
            ? "栅极接固定偏置，PMOS 的 vgs 为零，只留下 rₒ₂。"
            : "电阻负载将漏电流变化转换为输出电压。");
      break;
    }
    case "sf": {
      base = one;
      exact = div(gm, add(gm, body, go, go2, ext && inv(ext)));
      approx = ext ? div(gm, add(gm, inv(ext))) : one;
      condition = "gₘᵦ + gds₁ + gds₂ ≪ gₘ + 1/Rʟ";
      valid = v.gmb + gd + g(v.ro2) <= 0.1 * (v.gm + g(v.rl));
      steps = [
        "漏极接交流地，vgs = vin − vo，vds = −vo。体接地时 vbs = −vo，体接源时 vbs = 0。",
        "源端 KCL 为 gₘ(vin − vo) = (gₘᵦ + gds₁ + gds₂ + 1/RL) vo。",
        "将 vo 项合并。只有 gₘ 乘输入，体效应只改变反馈。断开 RL 后测得 Rout = 1/(gₘ + gₘᵦ + gds₁ + gds₂)。",
      ];
      insight =
        "直流偏移 VOUT = VIN − VGS。交流增益由反馈和分流决定，理想空载增益为 1，输出电阻仍为 1/gₘ。";
      break;
    }
    case "cg": {
      base = mul(gm, rd);
      exact = mul(k, par(load, finite(v.ro1) && ro, ext));
      approx = mul(add(gm, body), drain);
      condition = "Rᴅ′ ≪ rₒ₁，gₘrₒ₁ ≫ 1";
      valid = h > 0 && gd <= 0.1 * h && gd <= 0.1 * v.gm;
      steps = [
        "栅极接交流地，输入为源端电压。记 K = gₘ + gₘᵦ + gds₁，Rᴅ′ 为漏极负载与 RL 的并联。",
        "输出 KCL 为 (1/Rᴅ′ + gds₁) vo = K vin。由 iin = K vin − gds₁ vo 得 Rin = (1 + Rᴅ′/rₒ₁)/K。",
        "Av,total = Av,node · Rin/(Rin + Rsig)。vsig 置零时，漏端管子呈现 rₒ₁(1 + K Rsig)，仍需并联内部负载。",
      ];
      insight =
        "输入电流从源端流入。漏极电压升高后，rₒ₁ 的反向传输使所需输入电流减小，因此漏极负载越大，Rin 越高。";
      break;
    }
    case "cascode": {
      base = neg(mul(gm, rd));
      const u = add(gm2, body),
        t = add(u, go2);
      if (go) defs.alpha = div(t, add(t, go));
      if (go && go2) defs.Rcas = add(ro, ro2, mul(u, ro, ro2));
      exact = neg(
        mul(
          gm,
          !!go && s("alpha", true),
          par(load, !!go && !!go2 && s("Rcas", true), ext),
        ),
      );
      approx = neg(mul(gm, par(load, mul(gm2, ro, ro2), ext)));
      condition = "gₘ₂rₒ₁、gₘ₂rₒ₂ ≫ 1，gₘᵦ₂ ≪ gₘ₂";
      valid = v.gm2 * Math.min(v.ro1, v.ro2) >= 10 && v.gmb <= 0.1 * v.gm2;
      steps = [
        "令 K₂ = gₘ₂ + gₘᵦ₂ + gds₂。中间节点 X 的 KCL 为 (K₂ + gds₁) vx = gds₂ vo − gₘ₁ vin。",
        "消去 vx 得 Gm = gₘ₁ K₂/(K₂ + gds₁)，Rcas = rₒ₁ + rₒ₂ + (gₘ₂ + gₘᵦ₂)rₒ₁rₒ₂。",
        "将 Rcas、上拉支路及 RL 并联后乘以 −Gm。叠接 PMOS 上拉同样按其两个输出电阻与下管跨导计算。",
      ];
      insight =
        "把 M1 的输出电阻看成 M2 的源退化电阻，可得到 Rcas。外部负载很小时，提升管子自身的输出电阻对增益帮助有限。";
      break;
    }
    case "comp-cs": {
      base = neg(mul(gm, s("ro1")));
      exact = neg(mul(add(gm, gm2), par(ro, ro2, ext)));
      approx = neg(mul(num(2), gm, par(ro, ro2, ext)));
      condition = "gₘN ≈ gₘP，相差不超过 10%";
      valid = Math.abs(v.gm2 - v.gm) <= 0.1 * v.gm;
      steps = [
        "两管栅极共用 vin，源端分别接两条电源轨，交流电位均为零。",
        "按流入漏极定义电流，iN = gₘN vin + gdsN vo，iP = gₘP vin + gdsP vo。",
        "输出节点满足 iN + iP + vo/RL = 0。跨导相加，输出电导也相加。",
      ];
      insight =
        "输入上升时下拉增强、上拉减弱，输出同向受力。两管复用一份偏置电流，增益仍受并联输出电阻限制。";
      break;
    }
  }
  const a = evaluate(approx, v, defs),
    av = res.avNode;
  const estimate = finite(a) ? a : null;
  const error =
    av === null || estimate === null
      ? null
      : av === 0
        ? estimate === 0
          ? 0
          : null
        : 100 * Math.abs((estimate - av) / av);
  return {
    base,
    exact,
    approx,
    definitions: defs,
    steps,
    insight,
    condition,
    applicable: valid && error !== null && error <= 10,
    estimate,
    error,
  };
}
