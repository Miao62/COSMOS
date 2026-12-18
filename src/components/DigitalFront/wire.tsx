import { Cap, Dot, Gnd, Group, Inv, R, T, Wire } from "../../studio/svg";
import {
  action,
  blue,
  choice,
  dim,
  fmt,
  gold,
  grid,
  mint,
  red,
  slider,
  toggle,
  trace,
  violet,
  type Control,
  type Ctx,
  type Graph,
  type Lesson,
  type Metric,
  type Model,
  type Params,
} from "../../studio/types";
import {
  coupled,
  defaultWire,
  elmoreTerms,
  ladder,
  metalLine,
  repeater,
  scaleLength,
  scanRepeaters,
  wireDelay,
  type Repeater,
  type WireParams,
} from "../../digital/front/wire";
import { ordered } from "../../digital/front/math";
import {
  Aux,
  DataTable,
  dash,
  nonzero,
  scalar,
  send,
  tone,
  volts,
  VoltageSource,
} from "./shared";

const counts = [1, 2, 4, 8, 16];
const initial = {
  ...defaultWire,
  model: 2,
  segments: 2,
  edge: 1,
  geometry: 0,
  vdd: 1.2,
  k: 1,
  rho: 2e-8,
  l: 0.004,
  w: 1e-7,
  t: 2e-7,
  d: 4e-7,
  eps: 3e-11,
  fringe: 2.5e-12,
  coupling: 4e-12,
  coupled: 0,
  direction: 1,
  cc: 16e-15,
  m: 3,
  size: 2,
  cin: 2e-15,
  bufferC: 1e-15,
  bufferR: 1e3,
  limit: 150e-12,
  maxPower: 100e-6,
  freq: 1e9,
  segment: 1,
};
const lineTypes = ["集中 C", "集中 RC", "分段梯形", "中继器"];
const directions = ["同向", "静止", "反向"];
export function wireSettings(p: Params) {
  const metal = metalLine({
    rho: p.rho,
    l: p.l,
    w: p.w,
    t: p.t,
    d: p.d,
    eps: p.eps,
    fringe: p.fringe,
    coupling: p.coupling,
  });
  const { rw, cw, cc } = p.geometry ? metal : p;
  const effective = p.coupled ? coupled(cw, cc, 1 - p.direction) : cw;
  const base = { rd: p.rd, rx: p.rx, rw, cw: effective };
  const q = { ...base, rw: p.k * rw, cw: p.k * effective };
  return { q, base, metal, cc: cc * p.k, uncoupled: cw * p.k };
}
function wireControls(p: Params, n: number): Control[] {
  const { geometry: g, coupled: pair, model } = p;
  const detail = model === 3;
  return [
    ...(model >= 2
      ? [
          choice("segments", "分段 N", counts.map(String), {
            focus: "ladder",
            group: "离散网络",
          }),
        ]
      : []),
    ...(model === 2
      ? [
          slider("edge", "电阻编号", 0, n, "", 1, {
            focus: "R" + p.edge,
            hint: "0 为驱动端，点击任一电阻查看下游电容",
          }),
        ]
      : []),
    ...(detail
      ? [
          slider("m", "分成 m 段", 1, 12, "", 1, {
            group: "中继链",
            focus: "chain",
          }),
          slider("size", "中继尺寸", 0.5, 8, "倍", 0.25, {
            focus: "gate",
            disabled: p.m === 1,
          }),
          slider("segment", "展开第几段", 1, p.m, "", 1, {
            disabled: p.m === 1,
          }),
          slider("limit", "最大延时", 1e-12, 1e-8, "s", 1e-12, {
            log: true,
            group: "预算",
          }),
          slider("maxPower", "最大功耗", 1e-6, 0.01, "W", 1e-6, { log: true }),
          slider("freq", "完整周期频率", 0, 5e9, "Hz", 1e7),
          slider("cin", "单位 Cin", 0.1e-15, 20e-15, "F", 0.1e-15, {
            group: "中继单元",
            advanced: true,
            focus: "gate",
          }),
          slider("bufferR", "单位 Rd", 200, 20e3, "Ω", 50, {
            advanced: true,
            focus: "gate",
            log: true,
          }),
          slider("bufferC", "单位 Cd", 0, 20e-15, "F", 0.1e-15, {
            advanced: true,
            focus: "gate",
          }),
        ]
      : []),
    slider("k", "长度倍率", 1, 4, "倍", 0.025, {
      group: "金属线",
      focus: "line",
    }),
    toggle("geometry", "按截面计算", { focus: "line" }),
    ...(g
      ? [
          slider("l", "基准长度 l", 1e-5, 1e-2, "m", 1e-5, {
            focus: "line",
            log: true,
          }),
          slider("w", "线宽 w", 25e-9, 2e-6, "m", 5e-9, {
            focus: "w",
            log: true,
          }),
          slider("t", "金属厚 t", 50e-9, 1e-6, "m", 5e-9, {
            focus: "t",
            log: true,
          }),
          slider("d", "介质厚 d", 50e-9, 2e-6, "m", 5e-9, {
            focus: "d",
            log: true,
          }),
          slider("rho", "电阻率 ρ", 1e-8, 1e-7, "Ω·m", 1e-9, {
            advanced: true,
            group: "材料",
          }),
          slider("eps", "介电常数 ε", 1e-11, 1e-10, "F/m", 1e-12, {
            advanced: true,
          }),
          slider("fringe", "边缘电容", 0, 5e-11, "F/m", 0.1e-12, {
            advanced: true,
            focus: "d",
          }),
        ]
      : [
          slider("rw", "基准线阻 Rw", 0.01, 1e6, "Ω", undefined, {
            log: true,
            focus: "line",
            disabled: model === 0,
          }),
          slider("cw", "基准线容 Cw", 1e-18, 1e-10, "F", undefined, {
            log: true,
            focus: "line",
          }),
        ]),
    slider("rd", "驱动 Rd", 0, 100e3, "Ω", 1, { focus: "R0", group: "端口" }),
    slider("rx", "接收 CRX", 0, 500e-15, "F", 0.25e-15, { focus: "RX" }),
    toggle("coupled", "相邻线耦合", { focus: "neighbor", group: "相邻线" }),
    ...(pair
      ? [
          choice("direction", "相对方向", directions, { focus: "neighbor" }),
          g
            ? slider("coupling", "单位长度 Cc", 0, 1e-10, "F/m", 1e-12, {
                focus: "neighbor",
              })
            : slider("cc", "基准耦合 Cc", 0, 500e-15, "F", 0.25e-15, {
                focus: "neighbor",
              }),
        ]
      : []),
    slider("vdd", "供电 VDD", 0.8, 3.3, "V", 0.05, {
      focus: "Vin",
      advanced: true,
    }),
  ];
}

function resistor(
  ctx: Ctx,
  x: number,
  y: number,
  scale: number,
  j: number,
  chosen: number,
  color: string,
  label: string,
) {
  return (
    <Group
      id={"R" + j}
      onClick={() => ctx.set({ edge: j })}
      title={"选择 " + label + " 的下游电容"}
    >
      <g transform={`translate(${x} ${y}) scale(${scale} 1)`}>
        <R x={0} y={0} horizontal color={chosen === j ? gold : color} />
      </g>
      <T
        x={x}
        y={y - 22}
        color={chosen === j ? gold : dim}
        size={12}
        bold={chosen === j}
      >
        {label}
      </T>
    </Group>
  );
}
type DrawingProps = {
  ctx: Ctx;
  q: WireParams;
  vdd: number;
  n: number;
  selected: number;
  node: (i: number) => number;
  current: (i: number) => number;
  downstream: number;
  local: number;
};
function LadderDrawing({
  ctx,
  q,
  vdd,
  n,
  selected,
  node,
  current,
  downstream,
  local,
}: DrawingProps) {
  const dense = n > 8;
  const pitch = 464 / n,
    wireY = 96;
  const k = Math.min(1, pitch / 85);
  const start = 157;
  return (
    <>
      <VoltageSource id="Vin" x={41} y={145} color={blue} />
      <T x={44} y={61} color={blue} size={12}>
        {volts(vdd)}
      </T>
      <Wire d="M41 113V96H62" color={blue} flow={nonzero(current(0))} />
      {resistor(ctx, 94, wireY, 1, 0, selected, blue, "Rd")}
      <Wire d={`M126 96H${start}`} color={tone(node(0), vdd)} />
      <Dot x={start} y={wireY} color={tone(node(0), vdd)} />
      <T id="Y0" x={start} y={35} color={blue} size={13}>
        Y0
      </T>
      {Array.from({ length: n }, (_, i) => {
        const j = i + 1,
          x = start + pitch * j,
          mid = x - pitch / 2;
        const color = selected <= j ? gold : dim;
        const nodeColor = tone(node(j), vdd);
        const active = selected === j;
        return (
          <g key={j}>
            <Wire
              d={`M${x - pitch} 96H${mid - 32 * k}`}
              color={tone(node(i), vdd)}
            />
            {resistor(ctx, mid, wireY, k, j, selected, nodeColor, "R" + j)}
            <Wire
              d={`M${mid + 32 * k} 96H${x}`}
              color={nodeColor}
              flow={dense ? 0 : nonzero(current(j))}
            />
            <Dot
              id={"Y" + j}
              x={x}
              y={wireY}
              color={nodeColor}
              r={active ? 4.5 : 3}
              onClick={() => ctx.set({ edge: j })}
            />
            <T
              id={"Y" + j}
              x={x}
              y={35}
              size={dense ? 11 : 13}
              color={active ? gold : nodeColor}
              bold={active}
              onClick={() => ctx.set({ edge: j })}
            >
              Y{j}
            </T>
            <Wire d={`M${x} 96V117`} color={color} />
            <Cap
              id={"C" + j}
              x={x}
              y={149}
              color={color}
              onClick={() => ctx.set({ edge: j })}
            />
            <Gnd x={x} y={181} color={color} />
            <T x={x} y={210} size={dense ? 10 : 13} color={color}>
              {n <= 4 ? fmt(q.cw / n, "F", 3) : "C" + j}
            </T>
          </g>
        );
      })}
      <Wire d="M621 96H689V117" color={tone(node(n), vdd)} />
      <Cap id="RX" x={689} y={149} color={gold} />
      <Gnd x={689} y={181} color={gold} />
      <T x={689} y={210} color={gold} size={12}>
        CRX
      </T>
      <Group id={"R" + selected}>
        <T x={362} y={248} color={gold} bold>
          {selected ? "R" + selected : "Rd"} · 下游 {fmt(downstream, "F")} ·
          一阶矩贡献 {fmt(local, "s")}
        </T>
      </Group>
      <T x={362} y={274} color={dim} size={13}>
        每段 {fmt(q.rw / n, "Ω")} / {fmt(q.cw / n, "F")}　·　末端另加{" "}
        {fmt(q.rx, "F")}
      </T>
    </>
  );
}
function LumpedDrawing({
  q,
  model,
  vdd,
  y,
}: {
  q: WireParams;
  model: number;
  vdd: number;
  y: number;
}) {
  const i = (vdd - y) / (q.rd + (model ? q.rw : 0));
  const ink = tone(y, vdd);
  return (
    <>
      <VoltageSource id="Vin" x={105} y={152} color={blue} />
      <Wire
        d="M105 120V92H180"
        color={blue}
        flow={Number.isFinite(i) ? nonzero(i) : 0}
      />
      <T id="Vin" x={105} y={65} color={blue} bold>
        {volts(vdd)}
      </T>
      <R
        x={212}
        y={92}
        horizontal
        color={blue}
        id="R0"
        label={"Rd · " + fmt(q.rd, "Ω")}
      />
      <Wire d="M244 92H328" color={blue} />
      {model === 1 ? (
        <R
          x={360}
          y={92}
          horizontal
          label={"Rw · " + fmt(q.rw, "Ω")}
          id="line"
          color={gold}
        />
      ) : (
        <Wire d="M328 92H392" />
      )}
      <Wire d="M392 92H589V120" color={ink} />
      <Dot x={475} y={92} color={ink} />
      <Wire d="M475 92V120" color={ink} />
      <Cap id="line" x={475} y={152} color={ink} />
      <Gnd x={475} y={184} />
      <Cap id="RX" x={589} y={152} color={ink} />
      <Gnd x={589} y={184} />
      <T x={475} y={223} color={ink}>
        Cw · {fmt(q.cw, "F")}
      </T>
      <T x={605} y={223} color={ink}>
        CRX · {fmt(q.rx, "F")}
      </T>
      <T x={590} y={64} color={ink} bold>
        Y · {volts(y)}
      </T>
      <T x={355} y={262} color={dim}>
        {model
          ? "线阻全部集中在两只电容之前"
          : "忽略线阻，驱动器承担所有线容和接收负载"}
      </T>
    </>
  );
}

function GeometryDrawing({ p }: { p: Params }) {
  const { q, metal, cc } = wireSettings(p),
    w = 104 + 52 * Math.log10(p.w / 1e-7),
    h = 39 + 20 * Math.log10(p.t / 2e-7);
  const d = 68 + 38 * Math.log10(p.d / 4e-7),
    bottom = 215 - d;
  const left = 155 - w / 2;
  return (
    <>
      <rect
        x={43}
        y={57}
        width={359}
        height={158}
        fill="#18283b"
        stroke="#31485c"
      />
      {Array.from({ length: 17 }, (_, j) => (
        <path key={j} d={`M${52 + 20 * j} 215l-9 10`} stroke="#596e85" />
      ))}
      <Wire d="M43 215H402" color={mint} />
      <Group id="line">
        <rect
          x={left}
          y={bottom - h}
          width={w}
          height={h}
          fill={blue}
          fillOpacity=".25"
          stroke={blue}
        />
        <T x={155} y={bottom - h / 2} color={blue} bold>
          Y
        </T>
        <rect
          x={286}
          y={bottom - h}
          width={80}
          height={h}
          fill={gold}
          fillOpacity=".2"
          stroke={gold}
        />
        <T x={326} y={bottom - h / 2} color={gold} size={13}>
          邻线
        </T>
      </Group>
      <Group id="w">
        <Wire d={`M${left} ${bottom - h - 14}h${w}`} color={blue} />
        <T x={155} y={bottom - h - 28} color={blue} size={13}>
          w · {fmt(p.w, "m")}
        </T>
      </Group>
      <Group id="t">
        <Wire d={`M${left - 10} ${bottom - h}v${h}`} color={blue} />
        <T x={left - 23} y={bottom - h / 2} color={blue}>
          t
        </T>
      </Group>
      <Cap id="d" x={155} y={(bottom + 215) / 2} color={mint} />
      <Wire
        d={`M155 ${bottom}V${(bottom + 215) / 2 - 32}M155 ${(bottom + 215) / 2 + 32}V215`}
        color={mint}
      />
      <T id="d" x={179} y={(bottom + 215) / 2} color={mint} anchor="start">
        d · {fmt(p.d, "m")}
      </T>
      <Group id="neighbor">
        <path
          d={`M${left + w} ${bottom - h / 2}H${(left + w + 286) / 2 - 4}m8 0H286`}
          stroke={gold}
          strokeWidth={1.6}
        />
        {[-4, 4].map((i) => (
          <path
            key={i}
            d={`M${(left + w + 286) / 2 + i} ${bottom - h / 2 - 10}v20`}
            stroke={gold}
            strokeWidth={1.6}
          />
        ))}
      </Group>
      <T x={222} y={253} color={dim} size={13}>
        金属截面示意 · 尺寸未按实际比例
      </T>
      {[
        ["总长 l", fmt(p.k * p.l, "m")],
        ["方块电阻", fmt(metal.sheet, "Ω")],
        ["总线阻", fmt(q.rw, "Ω")],
        ["平板电容", fmt(p.k * metal.plate, "F")],
        ["边缘电容", fmt(p.k * metal.edge, "F")],
        ["相邻耦合", p.coupled ? fmt(cc, "F") : "关闭"],
      ].map(([label, value], i) => (
        <g key={label}>
          <T x={454} y={59 + 34 * i} color={dim} anchor="start">
            {label}
          </T>
          <T x={674} y={59 + 34 * i} color={i < 3 ? blue : mint} anchor="end">
            {value}
          </T>
        </g>
      ))}
    </>
  );
}

function RepeaterDrawing({
  p,
  ctx,
  driver,
}: {
  p: Params;
  ctx: Ctx;
  driver: Repeater;
}) {
  const { m, size, segment } = p,
    span = 592 / m;
  const cl = segment === m ? driver.rx : driver.cin * size;
  const source = segment === 1 ? driver.rd : driver.bufferR / size;
  const out = (m - 1) % 2 === 0 ? blue : mint;
  return (
    <>
      <T x={365} y={25} color={dim}>
        同一条线分为 {m} 段 · 插入 {m - 1} 个反相器
      </T>
      <T id="chain" x={60} y={77} color={blue} anchor="end">
        驱动
      </T>
      {Array.from({ length: m }, (_, i) => {
        const x = 71 + span * i,
          end = x + span,
          k = Math.min(0.75, span / 105),
          ink = i % 2 ? mint : blue;
        const active = segment === i + 1;
        return (
          <Group
            id={"B" + (i + 1)}
            key={i}
            onClick={() => ctx.set({ segment: i + 1 })}
            title={"展开第 " + (i + 1) + " 段"}
          >
            <Wire
              d={`M${x} 77H${end - (i === m - 1 ? 0 : 64 * k)}`}
              color={active ? gold : ink}
            />
            {i !== m - 1 && (
              <g transform={`translate(${end - 32 * k} 77) scale(${k})`}>
                <Inv x={0} y={0} color={ink} />
              </g>
            )}
            <T x={x + span / 2} y={51} size={12} color={active ? gold : dim}>
              {i + 1}
            </T>
          </Group>
        );
      })}
      <Dot x={663} y={77} color={out} />
      <T x={679} y={77} color={out} anchor="start">
        {(m - 1) % 2 ? "反相" : "同相"}
      </T>
      <T x={365} y={119} color={gold} bold>
        第 {segment} 段 · 线阻 {fmt(driver.rw / m, "Ω")} · 线容{" "}
        {fmt(driver.cw / m, "F")}
      </T>
      <Wire d="M82 174H129" color={blue} />
      <Dot x={82} y={174} color={blue} />
      <R
        id="gate"
        x={161}
        y={174}
        horizontal
        color={blue}
        label={"Rd " + fmt(source, "Ω")}
      />
      <Wire d="M193 174H319" color={blue} />
      {segment > 1 && (
        <>
          <Dot x={238} y={174} color={blue} />
          <Cap
            x={238}
            y={206}
            id="gate"
            color={blue}
            label={"Cd " + fmt(driver.bufferC * size, "F")}
          />
          <Gnd x={238} y={238} />
        </>
      )}
      <R x={351} y={174} id="line" horizontal label="Rw / m" color={gold} />
      <Wire d="M383 174H588" color={gold} />
      <Dot x={464} y={174} color={gold} />
      <Cap x={464} y={206} id="line" color={gold} label="Cw / m" />
      <Gnd x={464} y={238} />
      <Dot x={588} y={174} color={mint} />
      <Cap x={588} y={206} id="RX" color={mint} label={fmt(cl, "F", 3)} />
      <Gnd x={588} y={238} />
      <T x={588} y={150} color={mint}>
        {segment === m ? "CRX" : "下一级 Cin"}
      </T>
      <T x={362} y={271} color={dim} size={13}>
        下图合并线段符号，延时按每段 {counts[p.segments]} 节梯形网络的远端 50%
        交越相加。
      </T>
    </>
  );
}

const scans = new Map<string, ReturnType<typeof scanRepeaters>>();
function repeaterScan(data: Repeater, n: number, p: Params) {
  const key = JSON.stringify([data, n, p.limit, p.maxPower]);
  if (!scans.has(key)) {
    if (scans.size > 4) scans.delete(scans.keys().next().value!);
    scans.set(key, scanRepeaters(data, n, p.limit, p.maxPower));
  }
  return scans.get(key)!;
}
export const wire: Lesson = {
  id: "sw-wire",
  title: "分布互连",
  group: "互连与驱动",
  question: "点选一只电阻，观察它驱动哪些电容",
  initial,
  adjust: (p, e) => {
    const q = { ...p, ...e };
    if (
      e.rw !== undefined &&
      e.cw !== undefined &&
      e.rd !== undefined &&
      e.rx !== undefined &&
      e.model === undefined
    )
      Object.assign(q, { model: 2, geometry: 0, k: 1, coupled: 0 });
    q.edge = Math.min(q.edge, counts[q.segments]);
    q.segment = Math.min(q.segment, q.m);
    return q;
  },
  solve(p): Model {
    const { q, base, cc, uncoupled, metal } = wireSettings(p);
    const { vdd, edge, model } = p;
    const n = counts[p.segments],
      tapped = edge;
    const distributed = ladder(q, n);
    const terms = elmoreTerms(q, n),
      here = terms.terms[edge];
    const tauC = q.rd * (q.cw + q.rx),
      tauRC = (q.rd + q.rw) * (q.cw + q.rx);
    const far = distributed.crossing(n),
      near = distributed.crossing(0);
    const delay =
      model === 0 ? Math.LN2 * tauC : model === 1 ? Math.LN2 * tauRC : far;
    const duration = Math.max(4 * terms.elmore, 2.5 * tauRC);
    const x = ordered([
      ...grid(0, duration, 201),
      near,
      far,
      tauRC * Math.LN2,
      tauC * Math.LN2,
      distributed.crossing(edge),
    ]);
    const value = (t: number, tau: number) =>
      tau === 0 ? vdd : -vdd * Math.expm1(-t / tau);
    const farV = x.map((t) => vdd * distributed.at(t, n)),
      nearV = x.map((t) => vdd * distributed.at(t, 0));
    const lumpC = x.map((t) => value(t, tauC)),
      lumpRC = x.map((t) => value(t, tauRC));
    const selectedNode = x.map((t) => vdd * distributed.at(t, tapped));
    const time: Graph = {
      title: "阶跃",
      x,
      xUnit: "s",
      unit: "V",
      cursor: delay,
      play: true,
      events: ordered([
        near,
        far,
        tauRC * Math.LN2,
        tauC * Math.LN2,
        distributed.crossing(n, 0.9),
      ]),
      yMin: 0,
      yMax: vdd * 1.05,
      lines: [
        trace("Y0", nearV, blue, "Y0"),
        trace("Y" + n, farV, mint, "Y" + n),
        ...(edge > 0 && edge < n
          ? [trace("Y" + edge, selectedNode, gold, "Y" + edge)]
          : []),
        dash("集中 C", lumpC, dim, "line"),
        dash("集中 RC", lumpRC, violet, "line"),
      ],
      markers: [
        { x: delay, label: "t50", color: gold },
        { y: vdd / 2, label: "50%", color: dim },
      ],
      caption:
        "Y0 与 Y" +
        n +
        " 为分段网络近端和远端。近端无显式电容，阶跃时可立即跳变。",
    };
    const ks = ordered([...grid(1, 4, 41), p.k]);
    const lengths = ks.map((k) => scaleLength(base, k, n));
    const lengthPlot: Graph = {
      title: "长度",
      x: ks,
      key: "k",
      unit: "s",
      xUnit: "倍",
      lines: [
        trace(
          "τE",
          lengths.map((t) => t.elmore),
          mint,
          "line",
        ),
        trace(
          "远端 t50",
          lengths.map((t) => t.far50),
          blue,
          "RX",
        ),
        dash(
          "驱动项",
          lengths.map((t) => t.driver),
          dim,
          "R0",
        ),
        dash(
          "线自身",
          lengths.map((t) => t.self),
          gold,
          "line",
        ),
        dash(
          "末载项",
          lengths.map((t) => t.load),
          violet,
          "RX",
        ),
      ],
      caption: "只有 Rw × Cw 项与线长的平方成正比。其余分量含常数或一次项。",
    };
    const conv = counts.map((k) => wireDelay(q, k));
    const limit = counts.map((k) => wireDelay({ ...q, rd: 0, rx: 0 }, k).far50);
    const convergence: Graph = {
      title: "收敛",
      x: counts,
      unit: "s",
      cursor: n,
      pick: (_x, _y, i) => ({ segments: i }),
      lines: [
        {
          ...trace(
            "实际 t50",
            conv.map((v) => v.far50),
            mint,
            "RX",
          ),
          dots: true,
        },
        { ...trace("开路线 t50", limit, blue, "line"), dots: true },
        dash(
          "0.38 RwCw",
          counts.map(() => 0.38 * q.rw * q.cw),
          gold,
          "line",
        ),
      ],
      caption:
        "横轴为分段数 N，点击切换。0.38 RwCw 只用于理想驱动、末端开路的均匀线极限。",
    };
    const pairPlot: Graph = {
      title: "相邻线",
      x,
      xUnit: "s",
      unit: "V",
      cursor: far,
      play: true,
      lines: [
        trace("本线", farV, blue, "Y" + n),
        trace(
          "邻线",
          farV.map((v) =>
            p.direction === 0 ? v : p.direction === 1 ? 0 : vdd - v,
          ),
          gold,
          "neighbor",
        ),
        dash(
          "无耦合",
          (() => {
            const a = ladder({ ...q, cw: uncoupled }, n);
            return x.map((t) => vdd * a.at(t, n));
          })(),
          dim,
          "line",
        ),
      ],
      caption: "等幅同速的示意边沿，按相对斜率折算 Cc。未求两线串扰毛刺。",
    };
    const driver: Repeater = {
      ...q,
      vdd,
      bufferC: p.bufferC,
      bufferR: p.bufferR,
      cin: p.cin,
      freq: p.freq,
    };
    const repeat = model === 3 ? repeater(driver, p.m, p.size, n) : null;
    const scan = repeat ? repeaterScan(driver, n, p) : null;
    const best = scan?.best;
    const m = grid(1, 12, 12);
    const repeatPoints = repeat
      ? m.map((k) => repeater(driver, k, p.size, n))
      : [];
    const measured = repeat?.delay ?? delay;
    const plots: Graph[] = repeat
      ? [
          {
            title: "中继延时",
            x: m,
            key: "m",
            unit: "s",
            lines: [
              {
                ...trace(
                  "总 t50",
                  repeatPoints.map((v) => v.delay),
                  mint,
                  "chain",
                ),
                dots: true,
              },
            ],
            markers: [{ y: p.limit, label: "延时预算", color: gold }],
            caption: "横轴为线段数 m。固定当前中继尺寸，保持全线长度不变。",
          },
          {
            title: "中继功耗",
            x: m,
            key: "m",
            unit: "W",
            lines: [
              {
                ...trace(
                  "动态功耗",
                  repeatPoints.map((v) => v.power),
                  gold,
                  "chain",
                ),
                dots: true,
              },
            ],
            markers: [{ y: p.maxPower, label: "功耗预算", color: red }],
            caption: "每段经历一次完整充放电。各中继单元另计 Cin 和 Cd。",
          },
          ...(p.m > 1
            ? [
                {
                  title: "尺寸扫描",
                  x: grid(0.5, 8, 31),
                  key: "size",
                  unit: "s",
                  lines: [
                    trace(
                      "总 t50",
                      grid(0.5, 8, 31).map(
                        (k) => repeater(driver, p.m, k, n).delay,
                      ),
                      blue,
                      "gate",
                    ),
                  ],
                  caption: "横轴为中继器尺寸倍率。前一级会承担更大的 Cin。",
                },
              ]
            : []),
          lengthPlot,
        ]
      : [
          time,
          ...(p.coupled ? [pairPlot] : []),
          lengthPlot,
          convergence,
          {
            title: "线阻",
            x: ks,
            key: "k",
            xUnit: "倍",
            unit: "Ω",
            lines: [
              trace(
                "Rw",
                lengths.map((v) => v.rw),
                blue,
                "line",
              ),
            ],
          },
          {
            title: "线容",
            x: ks,
            key: "k",
            xUnit: "倍",
            unit: "F",
            lines: [
              trace(
                "Cw",
                lengths.map((v) => v.cw),
                mint,
                "line",
              ),
            ],
          },
        ];
    const now = (ctx: Ctx) =>
      ctx.plot === "阶跃" || ctx.plot === "相邻线" ? ctx.x : delay;
    const gauge = (ctx: Ctx, i: number) => vdd * distributed.at(now(ctx), i);
    const charge = (ctx: Ctx, i: number) =>
      i === 0
        ? q.rd > 0
          ? (vdd - gauge(ctx, 0)) / q.rd
          : ((gauge(ctx, 0) - gauge(ctx, 1)) * n) / q.rw
        : ((gauge(ctx, i - 1) - gauge(ctx, i)) * n) / q.rw;
    const totalRC = model === 0 ? tauC : model === 1 ? tauRC : terms.elmore;
    const metrics: Metric[] = repeat
      ? [
          [
            "链路延时",
            repeat.delay,
            "s",
            "chain",
            repeat.delay > p.limit ? "warn" : "ok",
          ],
          [
            "动态功耗",
            repeat.power,
            "W",
            "chain",
            repeat.power > p.maxPower ? "warn" : "ok",
          ],
          ["输出极性", repeat.inverted ? "反相" : "同相", "", "chain"],
          ["总电容", repeat.capacitance, "F", "gate"],
          ["每周期能量", repeat.energy, "J", "gate"],
        ]
      : [
          [model === 2 ? "Elmore τE" : "时间常数 τ", totalRC, "s", "line"],
          ["当前 t50", delay, "s", "RX"],
          ["近端 t50", near, "s", "Y0"],
          ["集中 RC 的 τ", tauRC, "s", "line"],
          ["线阻", q.rw, "Ω", "line"],
          ["有效线容", q.cw, "F", "line"],
          ["远端 t50", far, "s", "Y" + n],
          ["集中 C 的 τ", tauC, "s", "line"],
        ];
    return {
      model: repeat
        ? "分段响应 · 级间预算"
        : model === 2
          ? "线性状态空间 · 精确模态"
          : "一阶 RC · 解析解",
      views: p.geometry ? ["网络", "金属截面"] : undefined,
      actions: lineTypes.map((label, i) =>
        action(label, { model: i }, i === model),
      ),
      links: [
        send(
          "时序预算",
          "timing",
          { tpd: measured, locked: 1 },
          "复制当前模型的 50% 延时。Elmore 一阶矩仅作参考。",
          !(measured > 0),
        ),
      ],
      controls: wireControls(p, n),
      metrics,
      plots,
      warning: scan
        ? !best
          ? "没有满足延时和功耗预算的中继方案。"
          : repeat && (repeat.delay > p.limit || repeat.power > p.maxPower)
            ? "当前方案超预算，可载入合格候选。"
            : undefined
        : p.coupled
          ? "耦合用同幅同速假设折算。此处不预测串扰尖峰。"
          : undefined,
      extras: (ctx) => (
        <>
          {scan && (
            <>
              <Aux>
                <button
                  type="button"
                  disabled={!best}
                  onClick={() =>
                    best && ctx.set({ m: best.m, size: best.size })
                  }
                >
                  载入可行点中功耗最低者
                </button>
              </Aux>
              <p className="st-note">
                共 {scan.points.length} 点 · 延时超限 {scan.late} · 功耗超限{" "}
                {scan.hot}。
                {best
                  ? "选 m = " + best.m + "，尺寸 " + scalar(best.size) + " 倍。"
                  : "请放宽预算。"}
              </p>
            </>
          )}
          {model === 2 && (
            <p className="st-note">
              {edge ? "R" + edge : "Rd"} 驱动 {fmt(here.downstream, "F")}，贡献{" "}
              {fmt(here.delay, "s")}。下游电容以金色标记。
            </p>
          )}
        </>
      ),
      formula: repeat
        ? "t路径 = Σ t50,i   ·   P = f VDD² Σ Cᵢ"
        : model === 2
          ? "τE = Σ Rᵢ C下游 = " + fmt(terms.elmore, "s")
          : model === 0
            ? "τ = Rd (Cw + CRX)"
            : "τ = (Rd + Rw)(Cw + CRX)",
      terms: {
        Rᵢ: "R" + edge,
        C下游: "R" + edge,
        Rd: "R0",
        Cw: "line",
        CRX: "RX",
        Rw: "line",
        t路径: "chain",
        Cᵢ: "gate",
      },
      steps: [
        p.geometry
          ? "R□ = ρ/t = " +
            fmt(metal.sheet, "Ω") +
            "，Rw = R□·l/w。平板电容 εwl/d = " +
            fmt(metal.plate * p.k, "F") +
            "，另加边缘 " +
            fmt(metal.edge * p.k, "F") +
            "。"
          : "以基准线长的 " +
            scalar(p.k) +
            " 倍计算，实际线阻 " +
            fmt(q.rw, "Ω") +
            "，未计耦合的线容 " +
            fmt(uncoupled, "F") +
            "。",
        p.coupled
          ? "ic = Cc(dV₁/dt − dV₂/dt)。邻线" +
            directions[p.direction] +
            "，同幅同速近似为 " +
            p.direction +
            " × " +
            fmt(cc, "F") +
            " 的附加负载。"
          : "每段 Rw/N，后端接 Cw/N，最后一端再加 CRX。Cᵢ·dvᵢ/dt 等于经左右电阻流入的电流之和。",
        "从同一梯形网络的 C 和 G 矩阵求衰减模态，在远端响应中找 50% 交越。近端无独立电容，按电阻分压计算。",
        repeat
          ? "把线分成 " +
            repeat.m +
            " 段，插入 " +
            (repeat.m - 1) +
            " 个反相器。各段重算远端 50% 响应，视为下一级的理想阶跃。忽略级间波形畸变。"
          : "τE = 驱动项 " +
            fmt(terms.driver, "s") +
            " + 线自身 " +
            fmt(terms.self, "s") +
            " + 末端负载项 " +
            fmt(terms.load, "s") +
            "。只有一阶模型直接用 ln(2)·τ。",
        repeat
          ? "功耗按每周期完整充放一次。总电容 = Cw + CRX + (m−1) × 尺寸 × (Cin + Cd)。搜索 m=1…12 及 0.5、1、2、3、4、6、8 倍尺寸。"
          : "随长度增加，线自身项 Rw·Cw·(N+1)/(2N) 呈平方增长。驱动器充电和末端负载项包含一次项。",
      ],
      insight: repeat
        ? "分段可减小每段金属线的 RC，但额外的驱动与接收电容会提高能量。"
        : "分段后近端先响应。Elmore 一阶矩和实际交越时间是两种不同读数。",
      details: () => (
        <DataTable
          labels={["电阻", "阻值", "下游电容", "一阶矩贡献"]}
          rows={terms.terms.map((t, j) => [
            j ? "R" + j : "Rd",
            fmt(t.r, "Ω"),
            fmt(t.downstream, "F"),
            fmt(t.delay, "s"),
          ])}
        />
      ),
      probe: (ctx) =>
        repeat
          ? [
              ["线段", p.segment, "", "chain"],
              ["首段", repeat.start, "s", "chain"],
              ["中间每段", repeat.interior, "s", "gate"],
              ["末段", repeat.end, "s", "RX"],
            ]
          : model === 2
            ? [
                ["Y0", gauge(ctx, 0), "V", "Y0"],
                ...(edge !== 0 && edge !== n
                  ? [
                      [
                        "Y" + edge,
                        gauge(ctx, tapped),
                        "V",
                        "Y" + edge,
                      ] as Metric,
                    ]
                  : []),
                ["Y" + n, gauge(ctx, n), "V", "Y" + n],
                ["下游电容", here.downstream, "F", "R" + edge],
              ]
            : [
                ["Y", value(now(ctx), totalRC), "V", "RX"],
                ["总电容", q.cw + q.rx, "F", "line"],
              ],
      width: 732,
      height: 298,
      diagram: (ctx) =>
        ctx.view === "金属截面" ? (
          <GeometryDrawing p={p} />
        ) : repeat ? (
          <RepeaterDrawing p={p} ctx={ctx} driver={driver} />
        ) : model === 2 ? (
          <LadderDrawing
            ctx={ctx}
            q={q}
            n={n}
            selected={edge}
            node={(i) => gauge(ctx, i)}
            current={(i) => charge(ctx, i)}
            downstream={here.downstream}
            local={here.delay}
            vdd={vdd}
          />
        ) : (
          <LumpedDrawing
            q={q}
            model={model}
            vdd={vdd}
            y={value(now(ctx), totalRC)}
          />
        ),
    };
  },
};
