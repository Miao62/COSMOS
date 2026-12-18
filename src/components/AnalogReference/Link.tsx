import {
  action,
  slider,
  trace,
  blue,
  mint,
  gold,
  red,
  dim,
  fmt,
  type Params,
  type Graph,
  type Metric,
} from "../../studio/types";
import {
  Wire,
  Mos,
  Supply,
  R,
  Gnd,
  T,
  Dot,
  Group,
  Box,
} from "../../studio/svg";
import { operating, type OperatingPoint } from "../../analog/operating";
import { topologyNames } from "../../analog/design";
import {
  bandPoint,
  voltageToCurrent,
  type BandPoint,
} from "../../analog/reference/bandgap";
import { referencePorts } from "../../analog/reference/ports";
import {
  lab,
  link,
  otaLinks,
  current,
  voltage,
  temp,
  rail,
  range,
  mirror,
  optional,
  Meter,
  Port,
} from "./common";
import { network, startBG, selfLoop } from "./Band";

function Origin({ p, g }: { p: Params; g: BandPoint }) {
  const c = g.valid ? gold : red;
  return (
    <>
      <Supply x={107} y={48} id="vdd" />
      <Wire d="M107 48V84" />
      <Box
        x={34}
        y={84}
        w={146}
        h={82}
        label={p.bgLow ? "低压带隙" : "传统带隙"}
        sub={g.valid ? voltage(g.vo) : "未建立"}
        id="bgLow"
        color={c}
      />
      <Dot x={180} y={125} color={c} />
      <path
        d="M175 125L180 119L185 125L180 131Z"
        stroke={c}
        fill="#0c1828"
        strokeWidth={1.8}
      />
      <T x={207} y={107} size={13} color={c} id="bgLow">
        VBG
      </T>
      <Wire
        d="M107 166V223"
        color={p.bgStart ? mint : dim}
        dash={!p.bgStart}
        id="bgStart"
      />
      <Box
        x={36}
        y={223}
        w={142}
        h={61}
        id="bgStart"
        color={p.bgStart ? mint : red}
        label={p.bgStart ? "启动注入" : "启动断开"}
        sub={p.refSelfLoop ? "运放依赖带隙" : "运放独立偏置"}
      />
    </>
  );
}
function VICell({ p, g }: { p: Params; g: BandPoint }) {
  const u = voltageToCurrent(p, g),
    ok = u.valid;
  const c = ok ? mint : red;
  return (
    <>
      <Origin p={p} g={g} />
      <Wire d="M185 125H245" color={g.valid ? gold : red} />
      <Group id="viR" title="运放让电阻上端跟随 VBG">
        <path
          d="M245 98L340 149L245 200Z"
          fill="#102137"
          stroke={blue}
          strokeWidth={1.8}
        />
        <T x={259} y={125} color={gold} size={19}>
          +
        </T>
        <T x={259} y={172} color={c} size={19}>
          −
        </T>
        <T x={287} y={149} color={blue}>
          A
        </T>
      </Group>
      <Wire d="M340 149H373" color={blue} />
      <Supply x={415} y={29} id="vdd" />
      <Supply x={608} y={29} id="vdd" />
      <Mos
        x={415}
        y={61}
        p
        flip
        id="mirror"
        color={c}
        current={u.i}
        name="Mₚ"
      />
      <Mos
        x={608}
        y={61}
        p
        id="mirror"
        color={c}
        current={u.i * p.mirror}
        name="Mₒ"
      />
      <Wire d="M457 61H566M486 61V105H415" color={c} id="mirror" />
      <Dot x={486} y={61} color={c} />
      <Dot x={415} y={105} color={c} />
      <T x={519} y={39} color={c} id="mirror" size={13}>
        1 ∶ {fmt(p.mirror)}
      </T>
      <Wire d="M415 93V117" color={c} flow={u.i} />
      <Mos x={415} y={149} id="viR" name="Mₙ" current={u.i} color={blue} />
      <Wire d="M415 181V224" color={c} flow={u.i} />
      <Wire d="M415 211H215V172H245" color={c} id="viR" />
      <Dot x={415} y={211} color={c} />
      <R x={415} y={256} id="viR" label="RVI" color={c} />
      <Gnd x={415} y={288} />
      <T x={310} y={236} color={c} size={13} id="viR">
        Vₛ ≈ VBG
      </T>
      <T x={310} y={259} color={c} size={15} id="viR">
        {ok ? voltage(g.vo) : "未建立"}
      </T>
      <Wire d="M608 93V142" flow={u.i * p.mirror} color={c} id="mirror" />
      <Wire d="M608 142V155H633" color={c} id="mirror" />
      <Port
        x={633}
        y={155}
        label="I尾"
        value={u.i * p.mirror}
        amp
        id="mirror"
        invalid={!ok}
      />
      <Meter
        x={514}
        y={144}
        label="IREF"
        center
        value={ok ? current(u.i) : "—"}
        id="viR"
        color={c}
      />
      <Meter
        x={526}
        y={232}
        label="栅压余量"
        center
        value={g.valid ? voltage(p.vdd - u.gate) : "—"}
        id="vdd"
        color={p.vdd < u.gate ? red : mint}
      />
      <Meter
        x={662}
        y={232}
        label="Mₙ 余量"
        center
        value={g.valid ? voltage(u.drain - g.vo - u.ov) : "—"}
        id="viR"
        color={u.drain < g.vo + u.ov ? red : mint}
      />
    </>
  );
}
function CMCell({ p, g, o }: { p: Params; g: BandPoint; o: OperatingPoint }) {
  const c = o.valid ? mint : red;
  return (
    <>
      <Origin p={p} g={g} />
      <Wire d="M185 125H258" color={g.valid ? gold : red} />
      <Group id="cmScale" title="高阻输入的比例缓冲器">
        <path
          d="M258 70L376 125L258 180Z"
          stroke={blue}
          strokeWidth={1.9}
          fill="#102137"
        />
        <T x={300} y={125} color={blue} bold>
          × {fmt(p.cmScale)}
        </T>
        <T x={298} y={50} color={blue} size={14}>
          比例缓冲
        </T>
      </Group>
      <Wire d="M376 125H496" id="cmScale" color={c} />
      <T x={435} y={102} color={c} id="cmScale">
        {g.valid ? voltage(o.ocm) : "—"}
      </T>
      <Box
        x={496}
        y={97}
        w={114}
        h={56}
        label="CMFB"
        sub="共模目标"
        id="cmScale"
        color={c}
      />
      <Wire d="M610 125H652" color={c} id="cmScale" />
      <Box x={652} y={86} w={80} h={78} label="OTA" id="vcm" color={c} />
      <Wire d="M692 164V193H552V153" id="vcm" color={blue} />
      <T x={620} y={178} color={blue} size={12}>
        平均电压
      </T>
      <T x={612} y={47} color={dim} size={13}>
        {topologyNames[o.folded ? 3 : o.telescope ? 2 : 1]} · 器件模式
      </T>
      <Meter
        x={293}
        y={234}
        center
        label="可用下限"
        value={voltage(o.vmin)}
        color={blue}
        id="vcm"
      />
      <Meter
        x={459}
        y={234}
        center
        label="可用上限"
        value={voltage(o.vmax)}
        color={blue}
        id="vdd"
      />
      <Meter
        x={624}
        y={234}
        center
        label="最小余量"
        value={g.valid ? voltage(o.margin) : "—"}
        color={c}
        id="cmScale"
      />
    </>
  );
}

export const linkLesson = lab({
  id: "ref-link",
  title: "接入 OTA",
  group: "基准精度",
  question: "分别接通电压和电流两条路径",
  solve(p) {
    const g = bandPoint(p),
      u = voltageToCurrent(p, g),
      via = !!p.bgPort;
    const topo = p.topo > 0 && p.topo < 4 ? p.topo : 1,
      cm = { mode: 0, topo, useCM: 1, cmScale: p.cmScale };
    const q = operating({ ...p, ...cm }),
      v = referencePorts({ ...p, bias: 4 });
    const xs = range(0.2, 4, 241, p.cmScale, q.vmin / g.vo, q.vmax / g.vo);
    const rs = range(1e4, 5e5, 241, p.viR),
      is = rs.map((viR) => voltageToCurrent({ ...p, viR }, g));
    const supply = range(0.55, 5, 220, p.vdd);
    const zs = supply.map((vdd) => {
      const pp = { ...p, vdd };
      return { vdd, g: bandPoint(pp), u: voltageToCurrent(pp) };
    });
    const toCM = link(
      "09 · 比例缓冲至 CMFB",
      "op-cmfb",
      cm,
      "按 " +
        topologyNames[topo] +
        " 检查输出共模，以 " +
        fmt(p.cmScale, "倍") +
        " 缓冲后的基准作为反馈目标。",
      !q.valid,
    );
    const guard = via ? u.reason : g.reason || q.reason;
    const currentGraph: Graph = {
      title: "V/I 转换",
      x: rs,
      xUnit: "Ω",
      key: "viR",
      unit: "A",
      log: true,
      lines: [
        trace(
          "IREF",
          is.map((z) => (z.valid ? z.i : NaN)),
          blue,
          "viR",
        ),
        trace(
          "镜像后",
          is.map((z) => (z.valid ? z.i * p.mirror : NaN)),
          mint,
          "mirror",
        ),
      ],
      caption: "横轴为转换电阻。未达到运放栅压或电流管余量要求时不画电流。",
    };
    const voltageGraph: Graph = {
      title: "共模窗口",
      x: xs,
      xUnit: "倍",
      key: "cmScale",
      unit: "V",
      lines: [
        trace(
          "缓冲后",
          xs.map((x) => (g.valid ? x * g.vo : NaN)),
          gold,
          "cmScale",
        ),
        trace(
          "下限",
          xs.map(() => q.vmin),
          blue,
          "vcm",
        ),
        trace(
          "上限",
          xs.map(() => q.vmax),
          mint,
          "vdd",
        ),
      ],
      caption:
        "拖动缓冲比例，让目标进入上下限之间。入口还会检查输入对和尾管余量。",
    };
    const metrics: Metric[] = via
      ? [
          ["VBG", g.valid ? g.vo : null, "V", "bgLow"],
          ["V/I 后", u.valid ? u.i : null, "A", "viR"],
          ["镜像后", u.valid ? u.i * p.mirror : null, "A", "mirror"],
          ["基准总功耗", u.valid ? v.power : null, "W", "viR"],
        ]
      : [
          ["VBG", g.valid ? g.vo : null, "V", "bgLow"],
          ["缓冲目标", g.valid ? q.ocm : null, "V", "cmScale"],
          [
            "最小余量",
            g.valid ? q.margin : null,
            "V",
            "cmScale",
            q.valid ? "ok" : "bad",
          ],
          ["每端可用摆幅", q.valid ? q.swing : null, "V", "vcm"],
        ];
    return {
      model: via ? "V/I · 全负反馈" : "比例缓冲 · 工作点预检",
      width: 760,
      height: 319,
      actions: [
        { ...action("电压 → CMFB", { bgPort: 0 }, !via), plot: "共模窗口" },
        { ...action("V/I → 镜像", { bgPort: 1 }, via), plot: "V/I 转换" },
        action(
          "启动死锁",
          { refSelfLoop: 1, bgStart: 0 },
          !!p.refSelfLoop && !p.bgStart,
        ),
        action("独立启动", { bgStart: 1 }, !!p.bgStart),
      ],
      metrics,
      controls: [
        network,
        ...(via
          ? [
              slider("viR", "转换电阻 RVI", 1e4, 5e5, "Ω", 100, { log: true }),
              mirror,
            ]
          : [
              slider("cmScale", "缓冲比例 k", 0.2, 4, "倍", 0.01),
              slider("vcm", "输入共模", 0, 4, "V", 0.005),
            ]),
        rail,
        startBG,
        selfLoop,
        ...optional(
          temp,
          slider("bgIq", "每级运放静态电流", 0, 50e-6, "A", 0.1e-6),
        ),
      ],
      plots: [
        via ? currentGraph : voltageGraph,
        {
          title: "转换余量",
          x: supply,
          xUnit: "V",
          key: "vdd",
          unit: "V",
          lines: [
            trace(
              "栅压上限余量",
              zs.map((z) => (z.g.valid ? z.vdd - z.u.gate : NaN)),
              gold,
              "vdd",
            ),
            trace(
              "Mₙ 饱和余量",
              zs.map((z) => (z.g.valid ? z.u.drain - z.g.vo - z.u.ov : NaN)),
              blue,
              "viR",
            ),
          ],
          markers: [{ y: 0, label: "边界", color: red }],
          caption: "V/I 转换需额外的 VGS 与漏源余量。负值表示目标无法实现。",
        },
      ],
      diagram: () =>
        via ? <VICell p={p} g={g} /> : <CMCell p={p} g={g} o={q} />,
      warning: guard || undefined,
      formula: via
        ? "IREF = VBG / RVI　·　I尾 = N IREF"
        : "VCM = k VBG　·　Vmin ≤ VCM ≤ Vmax",
      terms: {
        IREF: "viR",
        VBG: "bgLow",
        RVI: "viR",
        N: "mirror",
        I尾: "mirror",
        VCM: "cmScale",
        k: "cmScale",
        Vmin: "vcm",
        Vmax: "vdd",
      },
      steps: [
        via
          ? "运放迫使 Mₙ 的源极跟随带隙输出，RVI 将电压变为电流，再用二极管连接的 Mₚ 复制。"
          : "比例级按理想高阻输入、低阻输出近似。基准不直接驱动反馈负载。",
        via
          ? "检查 VBG + VTH + VOVₙ ≤ VDD，再验证 VDD − |VTHₚ| − VOVₚ − VBG ≥ VOVₙ。"
          : "在 " +
            topologyNames[topo] +
            " 器件模式下由工作点求 Vmin、Vmax，并检查输入共模。仅预检静态余量，反馈动态在第 9 章查看。",
        "若运放偏置依赖同一带隙且没有独立启动电流，两条路径都会等待对方。启动后注入支路退出。",
        via
          ? "镜像后电流是给 OTA 的目标。" +
            (u.valid
              ? "当前复制 " +
                current(u.i) +
                " × " +
                fmt(p.mirror) +
                " = " +
                current(u.i * p.mirror) +
                "。"
              : "") +
            "同一带隙供两个端口时只计一次功耗。"
          : "当前输入共模 " +
            voltage(p.vcm) +
            "。保持原偏置与补偿，发送时接入本页的比例缓冲。",
      ],
      insight: via
        ? "第 5 章只接收固定电流与倍数。第 9、10 章使用共享设计，可继续扫温度和电源。"
        : "进入第 9 章后，检测器的共模范围还可能进一步收窄可行区。",
      links: via ? otaLinks(p, 4) : [toCM, link("回到带隙", "ref-band")],
    };
  },
});
