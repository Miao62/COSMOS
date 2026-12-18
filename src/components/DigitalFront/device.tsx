import {
  Cap,
  Dot,
  Gnd,
  Group,
  Mos,
  R,
  Supply,
  T,
  Wire,
} from "../../studio/svg";
import {
  action,
  blue,
  choice,
  dim,
  fmt,
  gold,
  grid,
  mint,
  slider,
  toggle,
  trace,
  violet,
  type Chapter,
  type Ctx,
  type Graph,
  type Lesson,
  type Params,
} from "../../studio/types";
import {
  deviceDefaults,
  devicePoint,
  equivalentSwitch,
  offLeak,
  scaleDevice,
  transferPoint,
  transferWave,
  unitCost,
  type DeviceParams,
} from "../../digital/front/device";
import { ordered } from "../../digital/front/math";
import {
  branchOn,
  dash,
  nonzero,
  reg,
  scalar,
  send,
  tone,
  VoltageHandle,
  volts,
  VoltageSource,
} from "./shared";

const initial = {
  ...deviceDefaults,
  clm: 0,
  body: 0,
  velocity: 0,
  sub: 0,
  eq: 0,
  lambda: 0.1,
  gamma: 0.4,
  vsb: 0.4,
  vcrit: 0.3,
  shift: -0.06,
  temp: 300,
  factor: 1.5,
  offRef: 1e-9,
  offGate: 0,
  unitCin: 1e-15,
  unitCd: 0.5e-15,
  ron: 6250,
  cin: 1e-15,
  cd: 0.5e-15,
};
function model(p: Params): DeviceParams {
  return {
    pmos: p.pmos,
    vdd: p.vdd,
    vt: p.vt,
    vtp: p.vtp,
    wn: p.wn,
    wp: p.wp,
    muN: p.muN,
    muP: p.muP,
    vgs: p.vgs,
    vds: p.vds,
    vsb: !p.eq && p.body ? p.vsb : 0,
    gamma: !p.eq && p.body ? p.gamma : 0,
    phi: 0.6,
    lambda: !p.eq && p.clm ? p.lambda : 0,
    vcrit: !p.eq && p.velocity ? p.vcrit : undefined,
    unitCin: p.unitCin,
    unitCd: p.unitCd,
  };
}
const device: Lesson = {
  id: "switch-device",
  title: "MOS 开关",
  group: "器件",
  question: "拖动漏压，观察导通与电流",
  initial,
  adjust: (p, edits) => {
    const v = { ...p, ...edits };
    if (v.vdd !== p.vdd) {
      v.vgs = Math.min(v.vdd, p.vgs === p.vdd ? v.vdd : v.vgs);
      v.vds = Math.min(v.vdd, p.vds === p.vdd ? v.vdd : v.vds);
    }
    return v;
  },
  solve(p) {
    const d = model(p),
      q = devicePoint(d),
      { vdd, vgs, vds } = d;
    const pmos = !!p.pmos,
      eq = !!p.eq,
      on = q.u > 0;
    const gate = pmos ? "VSG" : "VGS",
      drain = pmos ? "VSD" : "VDS";
    const effective = eq ? equivalentSwitch(vds, on, p.ron, p.cin, p.cd) : q;
    const { cin, cd, i, ron } = effective,
      tangent = eq ? ron : q.tangent,
      chord = eq ? ron : q.chord;
    const x = ordered(
      [...grid(0, vdd, 161), vds, q.sat].filter((v) => v <= vdd),
    );
    const amps = x.map((v) =>
      eq
        ? equivalentSwitch(v, on, p.ron, p.cin, p.cd).i
        : devicePoint({ ...d, vds: v }).i,
    );
    const slope = x.map((v) =>
      Math.abs(v - vds) <= 0.24 * vdd ? i + (v - vds) / tangent : NaN,
    );
    const plots: Graph[] = [
      {
        title: "漏极电流",
        x,
        key: "vds",
        unit: "A",
        xUnit: "V",
        yMin: 0,
        lines: [
          trace("|ID|", amps, mint, "M"),
          ...(!eq && on
            ? [
                dash("切线", slope, blue, "D"),
                dash(
                  "割线",
                  x.map((v) => (v <= vds + 0.16 * vdd ? v / chord : NaN)),
                  gold,
                  "D",
                ),
              ]
            : []),
        ],
        markers:
          on && !eq && q.sat <= vdd
            ? [
                {
                  x: q.sat,
                  label: p.velocity && q.u > p.vcrit ? "速度饱和" : "夹断",
                  color: gold,
                },
              ]
            : [],
        caption: eq
          ? "等效开关只判断栅压是否超过阈值。"
          : drain + " 横轴 · 切线看微小变化，割线连接原点和当前工作点。",
      },
    ];
    const off = (shift: number) =>
      offLeak(p.offGate, vdd, shift, p.temp, p.factor, p.offRef);
    const weak = off(p.shift),
      offsets = ordered([...grid(-0.12, 0.08), p.shift]),
      validOff = p.offGate < q.vt + p.shift;
    if (!eq) {
      const gateX = ordered([...grid(0, vdd, 121), vgs]);
      plots.push({
        title: "栅压扫描",
        x: gateX,
        key: "vgs",
        unit: "A",
        xUnit: "V",
        lines: [
          trace(
            "|ID|",
            gateX.map((v) => devicePoint({ ...d, vgs: v }).i),
            mint,
            "G",
          ),
        ],
        markers: [{ x: q.vth, label: "VTH", color: gold }],
        caption: gate + " 横轴 · 固定 " + drain + " = " + volts(vds),
      });
      if (p.sub)
        plots.push({
          title: "关断漏电",
          x: offsets,
          key: "shift",
          unit: "A",
          xUnit: "V",
          lines: [
            trace(
              "Ioff",
              offsets.map((s) => (p.offGate < q.vt + s ? off(s).current : NaN)),
              violet,
              "M",
            ),
          ],
          markers: [{ x: 0, label: "原阈值" }],
          caption: "横轴为阈值改变量。冻结关断栅压和漏压，独立估计弱反型电流。",
        });
    }
    const wd = pmos ? "wp" : "wn",
      mu = pmos ? "muP" : "muN";
    const beta = {
      vdd,
      vt: p.vt,
      vtp: p.vtp,
      bn: q.bn,
      bp: q.bp,
      wn: p.wn,
      wp: p.wp,
      muN: p.muN,
      muP: p.muP,
      lambda: d.lambda ?? 0,
    };
    const base = { ...d, lambda: 0, gamma: 0, vsb: 0, vcrit: undefined };
    const full = devicePoint(base);
    const changed = !!(p.clm || p.velocity || p.body);
    const resistance = (r: number) => (Number.isFinite(r) ? fmt(r, "Ω") : "∞");
    return {
      model: eq ? "理想开关 · 独立 RC" : "长沟道 · 四端模型",
      plots,
      views: eq ? undefined : ["偏置电路", "寄生电容"],
      actions: [
        action("零压差", { vds: 0 }, vds === 0),
        action("0.1 V", { vds: 0.1 }, vds === 0.1),
        ...(!eq && q.sat > 0 && q.sat <= vdd
          ? [action("到边界", { vds: q.sat }, Math.abs(vds - q.sat) < 1e-8)]
          : []),
        action("满摆幅", { vgs: vdd, vds: vdd }, vds === vdd && vgs === vdd),
      ],
      links: [
        { label: "模拟器件模型", send: { target: "device-lab", values: {} } },
        send(
          "传输模式",
          "switch-pass",
          {
            vdd,
            vt: p.vt,
            bn: q.bn,
            bp: q.bp,
            cl: 10e-15,
            body: p.body,
            gamma: p.gamma,
            high: 1,
            x: 0,
          },
          "固定 G 与 A 为 VDD，沿用 NMOS 参数，B 保持接地。",
        ),
        ...(!eq
          ? [
              send(
                "反相器",
                "inverter",
                { ...beta, topo: 3, cl: 10e-15, vin: 0 },
                "复制器件尺寸、迁移率、阈值、供电与 λ。反相器采用长沟道模型。",
              ),
              send(
                "瞬态与寄生",
                "switching",
                {
                  ...beta,
                  mode: 1,
                  topo: 3,
                  cl: 8e-15,
                  unitCd: p.unitCd,
                  unitCin: p.unitCin,
                  parasitic: 1,
                  fanout: 1,
                  gamma: 0,
                  vbn: 0,
                  bpBias: 0,
                  gl: 0,
                },
                "按两管 W/L 计算扩散电容与一级扇出，另加 8 fF 外载。体端接源极，移除直流外载。",
              ),
            ]
          : [
              send(
                "等效 RC",
                "switching",
                { vdd, mode: 0, rn: p.ron, rp: p.ron, cl: cd + cin },
                "两条支路都使用此 Ron。输出接 Cd 和下一级 Cin。",
              ),
            ]),
      ],
      controls: [
        choice("pmos", "器件", ["NMOS", "PMOS"], { group: "偏置", focus: "M" }),
        slider("vgs", gate, 0, vdd, "V", 0.005, { focus: "G" }),
        slider("vds", drain, 0, vdd, "V", 0.005, { focus: "D" }),
        ...(!eq
          ? [
              slider(wd, "沟道 W/L", 0.25, 32, "", 0.25, {
                focus: "M",
                log: true,
              }),
            ]
          : []),
        slider(
          pmos ? "vtp" : "vt",
          pmos ? "|VTP|" : "VTN",
          0.15,
          0.7,
          "V",
          0.005,
          { focus: "M", advanced: true, group: "工艺" },
        ),
        slider("vdd", "电源 VDD", 0.8, 3.3, "V", 0.05, {
          focus: "S",
          advanced: true,
        }),
        toggle("eq", "独立 R / C", {
          group: "等效模式",
          hint: "解除尺寸与电阻、电容的绑定",
        }),
        ...(eq
          ? [
              slider("ron", "Ron", 200, 20e3, "Ω", 50, {
                log: true,
                focus: "M",
              }),
              slider("cin", "Cin", 0.25e-15, 50e-15, "F", 0.25e-15, {
                focus: "Cin",
              }),
              slider("cd", "Cdiff", 0.25e-15, 50e-15, "F", 0.25e-15, {
                focus: "Cd",
              }),
            ]
          : [
              slider(
                mu,
                pmos ? "μpCox" : "μnCox",
                20e-6,
                500e-6,
                "A/V²",
                5e-6,
                { advanced: true, focus: "M", group: "单位沟道" },
              ),
              slider("unitCin", "每单位 Cin", 0.2e-15, 3e-15, "F", 0.1e-15, {
                advanced: true,
                focus: "Cin",
              }),
              slider("unitCd", "每单位 Cdiff", 0.1e-15, 2e-15, "F", 0.1e-15, {
                advanced: true,
                focus: "Cd",
              }),
              toggle("clm", "沟道长度调制", {
                group: "非理想因素",
                focus: "D",
                hint: p.clm
                  ? "课件用 1 + λVDS。这里从饱和边界起算，让电流连续。"
                  : undefined,
              }),
              ...(p.clm
                ? [slider("lambda", "λ", 0, 0.3, "V⁻¹", 0.01, { focus: "D" })]
                : []),
              toggle("body", "体效应", { focus: "B" }),
              ...(p.body
                ? [
                    slider("vsb", pmos ? "VBS" : "VSB", 0, 1.2, "V", 0.01, {
                      focus: "B",
                    }),
                    slider("gamma", "γ", 0, 0.8, "√V", 0.01, {
                      advanced: true,
                      focus: "B",
                      group: "体效应",
                    }),
                  ]
                : []),
              toggle("velocity", "速度饱和", { focus: "M" }),
              ...(p.velocity
                ? [
                    slider("vcrit", "Vcrit", 0.1, 1.2, "V", 0.01, {
                      focus: "M",
                    }),
                  ]
                : []),
              toggle("sub", "亚阈值对照", { focus: "M" }),
              ...(p.sub
                ? [
                    slider("shift", "阈值偏移", -0.12, 0.08, "V", 0.005, {
                      focus: "M",
                    }),
                    slider("temp", "温度", 250, 400, "K", 1, {
                      advanced: true,
                      group: "关断偏置",
                    }),
                    slider("factor", "斜率系数 n", 1, 2, "", 0.05, {
                      advanced: true,
                    }),
                    slider("offGate", "关断栅压", 0, 0.1, "V", 0.005, {
                      advanced: true,
                    }),
                    slider("offRef", "基准 Ioff", 0.1e-9, 10e-9, "A", 0.1e-9, {
                      advanced: true,
                    }),
                  ]
                : []),
            ]),
      ],
      metrics: [
        ["漏极电流", i, "A", "M"],
        ["工作区", eq ? (on ? "闭合" : "断开") : reg(q), "", "M"],
        ...(p.sub && !eq
          ? ([
              ["漏电倍数", validOff ? weak.ratio : null, "倍", "M"],
              ["关断 Ioff", validOff ? weak.current : null, "A", "M"],
            ] as import("../../studio/types").Metric[])
          : []),
        ["割线 R", chord, "Ω", "D"],
        ["切线 r", tangent, "Ω", "D"],
        ["阈值", q.vth, "V", "B"],
        ["小压差 Ron", ron, "Ω", "M"],
        ["Cin", cin, "F", "Cin"],
        ["Cdiff", cd, "F", "Cd"],
        ...(!eq
          ? ([
              ["β", q.beta, "A/V²", "M"],
            ] as import("../../studio/types").Metric[])
          : []),
      ],
      warning:
        p.sub && !eq && p.offGate >= q.vt + p.shift
          ? "关断栅压已触及偏移后的阈值，弱反型外推不可靠。"
          : undefined,
      formula: eq
        ? on
          ? "I = " + drain + " / Ron"
          : "I = 0"
        : q.u <= 0
          ? "u ≤ 0   ·   I = 0"
          : q.region === "triode"
            ? "I = β (u·" + drain + " − " + drain + "²/2)"
            : "I = β (u·Vsat − Vsat²/2) [1 + λ(" + drain + " − Vsat)]",
      terms: {
        I: "M",
        β: "M",
        Ron: "M",
        u: "G",
        Vsat: "D",
        [drain]: "D",
        λ: "D",
      },
      steps: eq
        ? [
            "栅压超过 VT 时闭合支路。",
            "闭合时电流由外设 Ron 决定，关断时电流为零。",
            "等效模式不再由 W/L 推导电阻或寄生。",
          ]
        : [
            "β = μCox × W/L = " +
              fmt(q.beta, "A/V²") +
              "。" +
              gate +
              " − VT = " +
              volts(q.u) +
              "。",
            "体端反偏 " +
              volts(d.vsb ?? 0) +
              "，VT = VT₀ + γ(√(0.6 + 反偏) − √0.6) = " +
              volts(q.vth, 4) +
              "。",
            on
              ? "分界 Vsat = " +
                (p.velocity ? "min(u, Vcrit)" : "u") +
                " = " +
                volts(q.sat) +
                "。饱和支路从分界起才乘沟道调制因子。"
              : "栅压未超过阈值，强反型模型给出零电流。",
            "割线 V/I = " +
              resistance(chord) +
              "，切线 1/gds = " +
              resistance(tangent) +
              "。压差趋近零时两者趋于 " +
              resistance(ron) +
              "。",
            ...(p.sub
              ? [
                  "漏电单算 I₀ exp[(Vg − ΔVT)/(nUT)]·[1 − exp(−VDD/UT)]。UT = " +
                    fmt(weak.ut, "V") +
                    "，此支路不叠加到强反型曲线。",
                ]
              : []),
          ],
      insight: eq
        ? "调整 Ron 不会改变 Cin 或 Cdiff。"
        : changed
          ? "固定几何与端口，原长沟道电流 " +
            fmt(full.i, "A") +
            "，当前 " +
            fmt(i, "A") +
            "。"
          : on && !i
            ? "沟道已经导通。两端等电位，电流为零。"
            : "固定 L 时加宽沟道会降低小压差 Ron，同时增大两侧寄生。",
      probe: () => [
        ["G", q.g, "V", "G"],
        ["D", q.d, "V", "D"],
        ["S", q.s, "V", "S"],
        ["B", q.b, "V", "B"],
        ["u", q.u, "V", "M"],
      ],
      width: 660,
      height: 282,
      diagram: (ctx) => (
        <DeviceDrawing
          ctx={ctx}
          d={d}
          q={q}
          on={on}
          amps={i}
          cin={cin}
          cd={cd}
          eq={eq}
        />
      ),
    };
  },
};

function DeviceDrawing({
  ctx,
  d,
  q,
  on,
  amps,
  cin,
  cd,
  eq,
}: {
  ctx: Ctx;
  d: DeviceParams;
  q: ReturnType<typeof devicePoint>;
  on: boolean;
  amps: number;
  cin: number;
  cd: number;
  eq: boolean;
}) {
  const p = !!d.pmos,
    ink = branchOn(on, p ? gold : blue),
    parasitic = ctx.view === "寄生电容" || eq;
  const dy = p ? 188 : 50,
    sy = p ? 50 : 188,
    gd = tone(q.g, d.vdd),
    dd = tone(q.d, d.vdd);
  const current = nonzero(amps);
  const channel = Math.max(0, Math.min(1, q.u / d.vdd)),
    end = on ? Math.max(0, 1 - d.vds / q.u) : 0;
  const top = (n: number) => 215 - 74 * n;
  return (
    <>
      <Wire id="G" d="M102 146V119H232" color={gd} />
      <VoltageSource id="G" x={102} y={178} color={gd} />
      <T id="G" x={102} y={102} color={gd} bold>
        G · {volts(q.g)}
      </T>
      <Dot id="G" x={102} y={119} color={gd} />
      {parasitic && (
        <>
          <Wire d="M169 119V146" color={gd} />
          <Dot x={169} y={119} color={gd} />
          <Cap id="Cin" x={169} y={178} color={gd} />
          <Gnd x={169} y={210} />
          <T x={157} y={245} color={gd} id="Cin">
            Cin · {fmt(cin, "F")}
          </T>
        </>
      )}
      {eq ? (
        <>
          {on ? (
            <R id="M" x={274} y={119} label="Ron" color={ink} />
          ) : (
            <Group id="M">
              <Wire d="M274 87V106L292 132 M274 132V151" color={ink} />
              <Dot x={274} y={106} />
              <Dot x={274} y={132} />
            </Group>
          )}
          <Wire d="M232 119H258" dash color={gd} />
        </>
      ) : (
        <Mos
          id="M"
          x={274}
          y={119}
          p={p}
          on={on}
          current={current}
          name={p ? "Mp" : "Mn"}
          body={p && q.b === q.s ? "VDD" : q.b === 0 ? "GND" : volts(q.b)}
        />
      )}
      <Wire
        id="D"
        d={`M274 ${p ? 151 : 87}V${dy}H404V${p ? 194 : 114}`}
        color={dd}
        flow={p ? current : -current}
      />
      <Dot x={404} y={dy} color={dd} />
      <T id="D" x={404} y={dy - 17} color={dd} bold>
        D · {volts(q.d)}
      </T>
      <VoltageSource x={404} y={p ? 226 : 146} id="D" color={dd} />
      {parasitic && (
        <>
          <Dot x={349} y={dy} color={dd} />
          <Wire d={`M349 ${dy}V${p ? 194 : 114}`} color={dd} />
          <Cap id="Cd" x={349} y={p ? 226 : 146} color={dd} />
          <Gnd x={349} y={p ? 258 : 178} />
          <T id="Cd" x={p ? 260 : 371} y={p ? 245 : 225} color={dd}>
            Cd · {fmt(cd, "F")}
          </T>
        </>
      )}
      <Wire
        id="S"
        d={`M274 ${p ? 87 : 151}V${sy}`}
        color={tone(q.s, d.vdd)}
        flow={p ? -current : current}
      />
      {p ? (
        <Supply x={274} y={50} label={volts(d.vdd)} color={blue} />
      ) : (
        <Gnd x={274} y={188} />
      )}
      <T id="S" x={259} y={sy + (p ? 8 : -8)} color={dim} anchor="end">
        S
      </T>
      <T id="M" x={260} y={p ? 167 : 71} anchor="end" color={mint} bold>
        {fmt(amps, "A")}
      </T>
      {!parasitic && (
        <T id="B" x={274} y={241} color={dim}>
          B · {volts(q.b)}
          {d.vsb ? " 反偏" : ""}
        </T>
      )}
      <VoltageHandle
        x={479}
        y={65}
        height={143}
        label={p ? "VSD" : "VDS"}
        id="D"
        vdd={d.vdd}
        value={d.vds}
        marks={eq ? [] : [q.sat]}
        set={(vds) => ctx.set({ vds })}
      />
      <Group id="M">
        <T x={580} y={67} color={ink} bold>
          {eq ? (on ? "闭合" : "断开") : reg(q)}
        </T>
        <T x={580} y={90} color={dim} size={12}>
          {eq ? "独立 RC" : "沟道示意"}
        </T>
        {eq ? (
          <>
            <Wire
              d={`M551 166H565L600 ${on ? 166 : 144} M600 166H614`}
              color={ink}
            />
            <Dot x={565} y={166} color={ink} />
            <Dot x={600} y={166} color={ink} />
          </>
        ) : (
          <>
            <path
              d="M533 214H628M533 125V215M628 125V215"
              stroke="#34495e"
              strokeWidth={1.3}
              fill="none"
            />
            {on && (
              <path
                d={`M533 214V${top(channel)}L628 ${top(end * channel)}V214Z`}
                fill={ink}
                fillOpacity=".25"
                stroke={ink}
                strokeWidth="1.5"
              />
            )}
            <T x={534} y={231} color={dim} size={12}>
              S
            </T>
            <T x={627} y={231} color={dim} size={12}>
              D
            </T>
          </>
        )}
      </Group>
    </>
  );
}

const passLesson: Lesson = {
  id: "switch-pass",
  group: "器件",
  title: "传输模式",
  question: "拖动 X，找出有效源端和停止充电的位置",
  initial: {
    vdd: 1.2,
    vt: 0.4,
    bn: 200e-6,
    bp: 200e-6,
    cl: 10e-15,
    high: 1,
    x: 0,
    body: 0,
    gamma: 0.4,
  },
  adjust: (p, e) => {
    const q = { ...p, ...e };
    if (e.high !== undefined && e.x === undefined) q.x = q.high ? 0 : q.vdd;
    if (e.vdd !== undefined) q.x = Math.min(q.x, q.vdd);
    return q;
  },
  solve(p) {
    const a = p.high ? p.vdd : 0,
      { vdd, bn, bp, cl, vt } = p;
    const data = { vdd, bn, cl, vt, gamma: p.body ? p.gamma : 0 };
    const point = (x: number) => transferPoint(data, a, x);
    const q = point(p.x),
      xs = ordered([...grid(0, vdd), q.limit, p.x]);
    const path = transferWave(data, a, p.x);
    const state = (ctx: Ctx) => {
      const x = ctx.plot === "释放 X" ? path[ctx.index].x : p.x;
      return { x, op: point(x) };
    };
    return {
      model: "对称 NMOS · B 接地",
      actions: [
        action("传 1", { high: 1, x: 0 }, !!p.high),
        action("传 0", { high: 0, x: vdd }, !p.high),
        action("到截止点", { high: 1, x: q.limit }),
        { label: "释放 X", plot: "释放 X", cursor: 0 },
      ],
      links: [
        send(
          "第 7 章传输门",
          "pass",
          {
            vdd,
            vt,
            bn,
            bp,
            cl,
            body: p.body,
            gamma: p.gamma,
            kind: 0,
            en: vdd,
            d: a,
            x0: p.x,
          },
          "沿用当前 NMOS 的端口电压、体效应、β 和 X 电容。可在第 7 章切换为互补传输门。",
        ),
      ],
      metrics: [
        ["有效源端", q.sourceName, "", "M"],
        ["过驱动 u", q.u, "V", "G"],
        ["A → X", q.i, "A", "M"],
        ["X 终值", q.end, "V", "X"],
        ["阈值", q.vth, "V", "B"],
        ["dX/dt", q.dx, "V/s", "X"],
      ],
      controls: [
        slider("x", "节点 X", 0, vdd, "V", 0.005, {
          focus: "X",
          group: "初值",
        }),
        toggle("body", "体效应", { focus: "B" }),
        ...(p.body
          ? [slider("gamma", "γ", 0, 0.8, "√V", 0.01, { focus: "B" })]
          : []),
        slider("vt", "初始阈值", 0.15, 0.7, "V", 0.01, { focus: "M" }),
        slider("cl", "储能 Cₓ", 1e-15, 200e-15, "F", 1e-15, {
          focus: "X",
          log: true,
        }),
        slider("vdd", "电源 VDD", 0.8, 3.3, "V", 0.05, {
          focus: "G",
          advanced: true,
        }),
        slider("bn", "等效 βn", 5e-6, 16e-3, "A/V²", 5e-6, {
          focus: "M",
          advanced: true,
          log: true,
        }),
      ],
      plots: [
        {
          title: "传输电流",
          x: xs,
          key: "x",
          unit: "A",
          xUnit: "V",
          lines: [
            trace(
              "A → X",
              xs.map((x) => point(x).i),
              mint,
              "M",
            ),
          ],
          markers: p.high ? [{ x: q.limit, label: "截止点", color: gold }] : [],
          caption: "横轴为 X 电压。负电流表示电荷从 X 流向 A。",
        },
        {
          title: "过驱动",
          x: xs,
          key: "x",
          unit: "V",
          xUnit: "V",
          lines: [
            trace(
              "VGS",
              xs.map((x) => point(x).vgs),
              blue,
              "G",
            ),
            trace(
              "VTH",
              xs.map((x) => point(x).vth),
              gold,
              "B",
            ),
            trace(
              "u",
              xs.map((x) => point(x).u),
              mint,
              "M",
            ),
          ],
          markers: [{ y: 0, label: "u = 0" }],
        },
        {
          title: "释放 X",
          x: path.map((q) => q.t),
          unit: "V",
          xUnit: "s",
          cursor: 0,
          play: true,
          lines: [
            trace(
              "X",
              path.map((q) => q.x),
              mint,
              "X",
            ),
          ],
          markers: [{ y: q.end, label: "终值", color: blue }],
          caption: q.i
            ? "积分 Cₓ dX / I，显示到完成 99% 电压变化。"
            : "当前无电流，忽略漏电后 X 保持不变。",
        },
      ],
      formula: "u = VDD − min(A, X) − VTH   ·   Cₓ dX/dt = I",
      terms: { VDD: "G", A: "A", X: "X", VTH: "B", I: "M", Cₓ: "X" },
      steps: [
        "固定 G = " +
          volts(vdd) +
          "、B = 0 V。沟道较低电势端作为源，实际源电位为 " +
          volts(q.source) +
          "。",
        "VSB = " +
          volts(q.vsb) +
          "，VTH = " +
          volts(q.vth) +
          "，VGS = " +
          volts(q.vgs) +
          "。当前工作区为" +
          reg(q) +
          "。",
        "传高电平时，VDD − X = VTH(X) 给出强反型截止点 " +
          volts(q.limit, 4) +
          "。若 X 初始更高，两端之间没有强反型通路。",
        "I 按 A 流向 X 为正。当前 I/Cₓ = " +
          fmt(q.dx, "V/s") +
          "，积分时体接点固定不变。",
      ],
      insight: p.high
        ? "X 越高，过驱动越小。反偏引起的阈值上升会进一步压低可传的高电平。"
        : "A 端保持低电位，栅源电压不随放电降低，X 可以回到地。",
      probe: (ctx) => {
        const { x, op } = state(ctx);
        return [
          ["X", x, "V", "X"],
          ["I", op.i, "A", "M"],
          ["VGS", op.vgs, "V", "G"],
          ["VSB", op.vsb, "V", "B"],
        ];
      },
      width: 640,
      height: 260,
      diagram: (ctx) => {
        const { x, op } = state(ctx),
          ink = tone(x, vdd),
          ac = tone(a, vdd);
        return (
          <>
            <Supply
              id="G"
              x={285}
              y={39}
              color={blue}
              label={"G · " + volts(vdd)}
            />
            <Wire id="G" d="M285 39V83" color={blue} />
            <VoltageSource x={105} y={182} id="A" color={ac} />
            <Wire d="M105 150V125H253" color={ac} flow={op.i} id="A" />
            <Dot
              x={105}
              y={125}
              color={ac}
              id="A"
              onClick={() => ctx.set({ high: +!p.high })}
              title="翻转 A"
            />
            <T
              x={105}
              y={99}
              color={ac}
              bold
              id="A"
              onClick={() => ctx.set({ high: +!p.high })}
            >
              A · {volts(a)}
            </T>
            <g transform="rotate(90 285 125)">
              <Mos id="M" x={285} y={125} current={-op.i} on={op.u > 0} />
            </g>
            <T id="B" x={285} y={151} color={dim} size={13}>
              B · GND
            </T>
            <Wire d="M317 125H447V150" id="X" flow={op.i} color={ink} />
            <Dot x={447} y={125} color={ink} />
            <Cap id="X" x={447} y={182} color={ink} label={fmt(cl, "F")} />
            <Gnd x={447} y={214} />
            <T id="X" x={447} y={99} color={ink} bold>
              X · {volts(x)}
            </T>
            <T id="M" x={285} y={188} color={op.u > 0 ? mint : dim} bold>
              {reg(op)} · {fmt(op.i, "A")}
            </T>
            <T id="M" x={285} y={215} color={dim} size={13}>
              有效源端 {op.sourceName} · B 保持接地
            </T>
            <VoltageHandle
              x={563}
              y={62}
              height={135}
              label="X"
              id="X"
              value={x}
              vdd={vdd}
              marks={p.high ? [q.limit] : []}
              set={(x) => {
                ctx.set({ x });
                if (ctx.plot === "释放 X") ctx.seek(0);
              }}
            />
          </>
        );
      },
    };
  },
};

const scaling: Lesson = {
  id: "switch-scale",
  group: "缩放",
  title: "恒电场缩放",
  question: "把尺寸缩小一半，能量还能降多少？",
  initial: {
    k: 1,
    lock: 0,
    cost: 0,
    waferCost: 1000,
    slots: 200,
    defects: 0.5,
  },
  solve(p) {
    const locked = !!p.lock,
      k = p.k,
      q = scaleDevice(k, locked),
      base = scaleDevice(1);
    const x = ordered([...grid(1, 4, 121), k]),
      all = x.map((v) => scaleDevice(v, locked));
    const cost = (v: number) => unitCost(v, p.waferCost, p.slots, p.defects);
    const lots = cost(k);
    return {
      model: "单位器件 · 恒电场假设",
      actions: [1, 2, 3, 4].map((n) => action("κ = " + n, { k: n }, k === n)),
      controls: [
        slider("k", "缩放系数 κ", 1, 4, "", 0.01, {
          focus: "scale",
          group: "比例",
        }),
        toggle("lock", "电压无法同比缩小", { focus: "VDD" }),
        toggle("cost", "估算裸片成本", {
          group: "成本对照",
          hint: "教学算例，成本按任意货币单位计。",
        }),
        ...(p.cost
          ? [
              slider("waferCost", "假定晶圆单价", 100, 50000, "", 100),
              slider("slots", "每片基准可排数", 10, 2000, "个", 1),
              slider("defects", "基准平均缺陷数", 0, 5, "", 0.01),
            ]
          : []),
      ],
      probe: p.cost
        ? () => [
            ["可排", lots.dieCount, "个", "scale"],
            ["良率", 100 * lots.yieldRate, "%", "scale"],
            ["每颗成本", lots.cost, "", "cost"],
          ]
        : undefined,
      metrics: [
        ["完整开关能量", q.energy, "J", "C"],
        ["延时", locked ? "待重算" : q.delay, "s", "scale"],
        ["面积", q.area, "倍", "scale"],
        ["密度", q.density, "倍", "scale"],
        ["节点电容", q.c, "F", "C"],
        ["供电", q.v, "V", "VDD"],
      ],
      plots: [
        {
          title: "开关能量",
          x,
          key: "k",
          unit: "J",
          lines: [
            trace(
              "CV²",
              all.map((q) => q.energy),
              mint,
              "C",
            ),
            dash(
              locked ? "恒场参考" : "锁压参考",
              x.map((v) => scaleDevice(v, !locked).energy),
              gold,
              "VDD",
            ),
          ],
          caption: "横轴为 κ，能量按完成一次充放电计算。",
        },
        {
          title: "相对尺度",
          x,
          key: "k",
          unit: "倍",
          lines: [
            trace(
              "电容",
              all.map((q) => q.c / base.c),
              blue,
              "C",
            ),
            trace(
              "面积",
              all.map((q) => q.area),
              mint,
              "scale",
            ),
            trace(
              "电压",
              all.map((q) => q.v / base.v),
              gold,
              "VDD",
            ),
          ],
        },
        {
          title: "密度",
          x,
          key: "k",
          unit: "倍",
          lines: [
            trace(
              "相对密度",
              all.map((q) => q.density),
              violet,
              "scale",
            ),
          ],
        },
        ...(!locked
          ? [
              {
                title: "延时",
                x,
                key: "k",
                unit: "s",
                lines: [
                  trace(
                    "延时",
                    all.map((q) => q.delay),
                    blue,
                    "scale",
                  ),
                ],
              },
            ]
          : []),
        ...(p.cost
          ? [
              {
                title: "成本",
                x,
                key: "k",
                unit: "",
                lines: [
                  trace(
                    "每颗成本",
                    x.map((v) => cost(v).cost),
                    mint,
                    "cost",
                  ),
                ],
                caption:
                  "每颗成本 = 晶圆单价 / (可排裸片数 × 良率)。忽略边缘、封装与测试费用。",
              },
            ]
          : []),
      ],
      formula: locked
        ? "C = C₀ / κ   ·   E = C VDD² = E₀ / κ"
        : "C = C₀ / κ   ·   V = V₀ / κ   ·   E = E₀ / κ³",
      terms: { C: "C", κ: "scale", VDD: "VDD", V: "VDD" },
      steps: [
        "从 10 fF、1.2 V 和 20 ps 出发，基准能量为 14.4 fJ。",
        "长宽同时除以 κ，面积变为 " +
          scalar(q.area) +
          " 倍，单位面积可容纳 " +
          scalar(q.density) +
          " 倍器件。",
        "C = " +
          fmt(q.c, "F") +
          "，V = " +
          volts(q.v) +
          "，供电能量 C·V² = " +
          fmt(q.energy, "J") +
          "。",
        locked
          ? "电压被锁定。需用新的电流与电容求延时。"
          : "恒电场条件下延时也除以 κ，得到 " + fmt(q.delay, "s") + "。",
        ...(p.cost
          ? [
              "按课件的聚集缺陷模型，良率 = (1 + 基准平均缺陷数 × 相对面积 / 3)⁻³ = " +
                scalar(100 * lots.yieldRate, 2) +
                "%。每片可排数按缩放前数量乘 κ² 后取整。",
            ]
          : []),
      ],
      warning: locked
        ? "只锁定供电后，延时需按电流与电容重新求解。"
        : undefined,
      insight:
        "在相同 κ 下，锁定电压会让开关能量变为恒电场估计的 " +
        scalar(k * k) +
        " 倍。",
      width: 640,
      height: 244,
      diagram: (ctx) => (
        <>
          {[base, q].map((v, i) => {
            const xc = i ? 326 : 118,
              w = 138 / v.k,
              c = i ? mint : blue;
            return (
              <Group
                id="scale"
                key={i}
                onClick={() => ctx.set({ k: i ? 2 : 1 })}
                title={i ? "κ = 2" : "基准尺寸"}
              >
                <T x={xc} y={28} color={c} bold>
                  {i ? "κ = " + scalar(k) : "基准 · κ = 1"}
                </T>
                <rect
                  x={xc - 69}
                  y={50}
                  width={138}
                  height={138}
                  stroke="#374b62"
                  strokeDasharray="4 4"
                  fill="none"
                />
                <g
                  transform={`translate(${xc - w / 2} ${119 - w / 2}) scale(${w / 138})`}
                >
                  <rect
                    x={0}
                    y={0}
                    width={138}
                    height={138}
                    stroke={c}
                    strokeWidth={2}
                    fill={c}
                    fillOpacity=".08"
                  />
                  <rect
                    x={12}
                    y={34}
                    width={114}
                    height={70}
                    rx={4}
                    stroke={c}
                    fill={c}
                    fillOpacity=".18"
                  />
                  <rect
                    x={58}
                    y={12}
                    width={22}
                    height={114}
                    stroke={gold}
                    fill={gold}
                    fillOpacity=".4"
                  />
                  {[34, 104].map((x) => (
                    <rect
                      key={x}
                      x={x - 7}
                      y={62}
                      width={14}
                      height={14}
                      fill={c}
                    />
                  ))}
                </g>
                <T x={xc} y={213} color={c}>
                  A = {scalar(v.area, 4)}
                </T>
              </Group>
            );
          })}
          <Supply x={516} y={56} label={volts(q.v)} color={blue} id="VDD" />
          <Wire d="M516 56V78L531 96M516 102V108" color={blue} />
          <Dot x={516} y={78} color={blue} />
          <Dot x={516} y={102} color={blue} />
          <Cap x={516} y={140} id="C" color={mint} label={fmt(q.c, "F")} />
          <Gnd x={516} y={172} />
          <T x={522} y={213} color={mint} bold>
            {fmt(q.energy, "J")}
          </T>
        </>
      ),
    };
  },
};

export const deviceChapter: Chapter = {
  code: "01",
  title: "数字器件",
  subtitle: "Device & Scaling",
  lessons: [device, passLesson, scaling],
};
