import { useGraphView } from "../Experiment/useGraphView";
import { ScopeSplit } from "../ScopeSplit";
import { useCourseJump } from "../../courseJump";
import { useBench } from "./useBench";
import { selected } from "./session";
import { Links, Reading, biasKey, branchKey, ratioKey } from "./Links";
import { MirrorActions } from "../Experiment/Analog";
import { publish } from "../../spectral/bridge";
import { useMemo, useEffect } from "react";
import { Compare } from "./Compare";
import { Icon, type IconName } from "../Icon";
import { Seg } from "../DifferentialLab/DiffInspector";
import type { CrossLabTarget, DiffDesign } from "../../differential/types";
import { fmt } from "../../amplifier/units";
import {
  experiments,
  solveMirror,
  output,
  transistor,
  reference,
  type Lesson,
} from "../../mirror/model";
import {
  otaDC,
  otaDevices,
  otaLinear,
  differentialBias,
} from "../../mirror/ota";
import {
  OtaCircuit,
  MirrorCircuit,
  NetworkCircuit,
  Distribution,
} from "./Schematic";
import { Controls } from "./Controls";
import { MirrorPlot } from "./Plot";
import { Formula } from "./Formula";
import "../../styles/mirror-lab.css";
const icons: IconName[] = [
  "tree",
  "layers",
  "grid",
  "switch",
  "cpu",
  "layers",
  "static",
  "tree",
  "pulse",
  "scope",
];

export function MirrorLab({
  transfer,
  go,
  toDiff,
  visible,
}: {
  transfer?: import("../../studio/types").Transfer | null;
  go: (t: CrossLabTarget) => void;
  toDiff: (d: DiffDesign) => void;
  visible: boolean;
}) {
  const bench = useBench(visible, transfer);
  const chartView = useGraphView(bench.s.d.id, visible && !bench.compare);
  const {
    s,
    saved,
    compare,
    open,
    phase,
    play,
    navigate,
    set,
    change,
    onView,
  } = bench;
  useCourseJump("current-mirror-lab", (k) => {
    if (Object.hasOwn(experiments, k)) navigate(k as Lesson);
  });
  const { d, tab, view, ideal, branch } = s;
  const id = d.id,
    ota = id === "ota",
    net = id === "network",
    dist = id === "distribution",
    cs = d.circuit !== "basic";
  const m = useMemo(() => solveMirror(selected(d, branch)), [d, branch]),
    q = useMemo(() => (ota ? otaDC(d) : null), [d]),
    a = useMemo(() => (q ? otaLinear(d, q) : null), [d, q]);
  const running = phase !== null;
  useEffect(() => {
    publish(
      "Mirror",
      a
        ? {
            gm: a.net.mos[0].gm,
            gm2: a.net.mos[2].gm,
            ro: 1 / a.net.mos[0].gds,
            ro2: 1 / a.net.mos[2].gds,
          }
        : {
            gm: d.small ? d.gm : m.r.bottom.gm,
            ratio: m.r.n,
            ro: d.small ? d.ro : m.r.bottom.ro,
          },
    );
  }, [a, m, d]);
  const adaptive = id === "basic" && running && view === "原理图";
  const osc = Math.sin((phase ?? 0) * 2 * Math.PI);
  const moving = useMemo(() => {
    if (phase === null || ota || net || dist) return { d, m };
    if (adaptive) {
      const r = m.r,
        start = reference({ ...d, ref: d.ref * 0.55 }).gate;
      const gate = start + (r.gate - start) * (1 - Math.exp(-phase * 6));
      const current = transistor(r.s, gate, gate);
      const ref = { ...r, x: gate, gate, bottom: current };
      const o = output(d, ref);
      return {
        d,
        m: { ...m, r: ref, o, totalOutput: o.i, power: (d.ref + o.i) * d.vdd },
      };
    }
    if (id === "active") {
      const delta = d.ref * d.amplitude * osc,
        gate =
          m.r.gate +
          delta /
            ((d.small ? d.gm : m.r.bottom.gm) +
              1 / (d.small ? d.ro : m.r.bottom.ro));
      return {
        d: { ...d, ref: d.ref + delta },
        m: {
          ...m,
          r: { ...m.r, gate, x: gate },
          totalOutput: m.o.i + m.ai * delta,
          power: (d.ref + delta + m.o.i + m.ai * delta) * d.vdd,
          o: { ...m.o, i: m.o.i + m.ai * delta },
        },
      };
    }
    const n = { ...d, out: d.vdd * (0.55 + 0.44 * osc) };
    return { d: n, m: solveMirror(n) };
  }, [phase, d, m, adaptive, ota, net, dist, id, osc]);
  useEffect(() => {
    if (!visible || compare || !running) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const t = (performance.now() - start) / 5300;
      play(adaptive && t >= 1 ? null : t % 1);
    }, 48);
    return () => clearInterval(timer);
  }, [visible, compare, running, adaptive]);

  const [title, sub] = experiments[id];
  const byUpper =
    !!moving.m.o.m3 && moving.m.o.m3.margin < moving.m.o.m2.margin;
  const unachievable =
    !!moving.m.r.errors.length || moving.m.min > moving.d.vdd;
  const margin =
    (moving.d.pmos ? moving.d.vdd - moving.d.out : moving.d.out) - moving.m.min;
  const toDevice = () =>
    go({
      workspace: "device-lab",
      label: "M1",
      hint: "参考管工作点",
      devicePatch: q
        ? { ...otaDevices(d).n, gate: q.m1.gate, drain: q.m1.drain, body: q.vp }
        : { ...m.r.s, gate: m.r.gate, drain: m.r.x },
    });
  const toAmp = () =>
    go({
      workspace: "amplifier-lab",
      label: "Bias",
      hint: "偏置传递",
      ampTopology:
        cs || d.application === "cascode"
          ? "cascode"
          : d.application === "sf"
            ? "sf"
            : d.application === "cg"
              ? "cg"
              : "cs",
      ampPatch:
        a && q
          ? {
              gm: a.net.mos[1].gm,
              gm2: a.net.mos[3].gm,
              ro1: a.net.mos[1].gds ? 1 / a.net.mos[1].gds : 1e5,
              enableRo: a.net.mos[1].gds > 0,
              ro2: 1 / a.net.mos[3].gds,
              gmb: a.net.mos[1].gmb,
              enableBody: d.body,
              load: "pmos",
              vdd: d.vdd,
              id: q.m2.current,
            }
          : {
              gm: d.small ? d.gm : m.o.m2.gm,
              gm2: d.small ? d.gmP : (m.o.m3?.gm ?? m.r.bottom.gm),
              ro1: isFinite(m.o.m2.ro) ? m.o.m2.ro : 1e5,
              enableRo: isFinite(m.o.m2.ro),
              gmb: m.o.m3?.gmb,
              enableBody: d.body,
              ro2: ideal ? Infinity : (m.o.m3?.ro ?? m.o.rout),
              load: d.application === "load" ? "pmos" : undefined,
              vdd: d.vdd,
              id: ideal ? d.ref * m.r.n : m.o.i,
            },
    });
  const sendDiff = () =>
    toDiff(
      differentialBias(
        d,
        ota ? d.iss : ideal ? d.ref * m.r.n : Math.max(1e-8, m.o.i),
        ota ? (d.finite ? d.rss : Infinity) : ideal ? Infinity : m.o.rout,
      ),
    );
  const errors = q
    ? [...q.failures, ...q.regions]
    : running && !adaptive
      ? moving.m.r.errors.length
        ? moving.m.r.errors
        : moving.m.o.valid
          ? []
          : ["输出进入线性区"]
      : moving.m.errors;
  const txt =
    errors[0] ??
    (q
      ? d.clamped
        ? "外部电压钳位"
        : "空载 · KCL 平衡"
      : adaptive
        ? "定性建立 · 非瞬态仿真"
        : net
          ? "指定偏流 · 应用示意"
          : id === "active"
            ? "低频小信号"
            : "饱和区");
  const choices: Record<string, string> = ota
    ? {
        原理图: "原理图",
        小信号: "小信号",
        短路跨导: "短路跨导",
        "测 Rout": "测 Rout",
      }
    : net
      ? { 直流: "直流", 交流: "交流", 叠加: "信号叠加" }
      : dist
        ? { 原理图: "分配网络" }
        : { 原理图: "原理图", 小信号: "小信号" };
  const signal = running ? 0.002 * osc : 0.001;
  const patches: ("clm" | "mis" | "body" | "finite")[] = ota
    ? ["clm", "body", "finite"]
    : cs
      ? ["clm", "mis", "body"]
      : ["clm", "mis"];
  return (
    <Links.Provider value={bench.links}>
      <main
        ref={bench.root}
        onPointerDownCapture={bench.start}
        onFocusCapture={bench.focus}
        onScroll={bench.watch}
        className="differential-lab mirror-lab"
        aria-label="Current Mirror Lab 电流镜与偏置实验室"
      >
        <aside className="dx-left">
          <div className="dx-scroll">
            <div className="dx-book">
              <span>05</span>
              <div>
                电流镜与偏置<small>CURRENT MIRROR</small>
              </div>
            </div>
            {(Object.keys(experiments) as Lesson[]).map((key, i) => (
              <div key={key}>
                {[0, 3, 7].includes(i) && (
                  <div className="dx-section">
                    {i === 0
                      ? "电流复制"
                      : i === 3
                        ? "精度与偏置"
                        : "放大器应用"}
                  </div>
                )}
                <button
                  data-mirror={key}
                  className="dx-nav"
                  aria-pressed={id === key}
                  onClick={() => navigate(key)}
                >
                  <Icon name={icons[i]} size={16} />
                  {experiments[key][0]}
                  {id === key && <i />}
                </button>
              </div>
            ))}
            <div className="dx-section">模型补丁</div>
            {patches.map((k) => (
              <button
                key={k}
                className="dx-switch"
                data-mirror-patch={k}
                aria-pressed={d[k]}
                onClick={() => set({ ...d, [k]: !d[k] })}
              >
                <span>
                  {
                    {
                      clm: "沟道长度调制",
                      mis: "局部失配",
                      body: "体效应",
                      finite: "有限尾阻",
                    }[k]
                  }
                </span>
                <small>
                  {{ clm: "λ", mis: "Δ", body: "γ", finite: "RSS" }[k]}
                </small>
                <i />
              </button>
            ))}
            <div className="dx-section">联动实验</div>
            <button className="dx-nav" onClick={toDevice}>
              Device Lab ↗
            </button>
            <button className="dx-nav" onClick={toAmp}>
              Amplifier Lab ↗
            </button>
            <button className="dx-nav" onClick={sendDiff}>
              Differential Lab ↗
            </button>
          </div>
          <button className="mx-jump" onClick={bench.sections}>
            {bench.adjusting ? "看图" : "调参"}
          </button>
          <button className="dx-compare" onClick={() => open(true)}>
            <Icon name="panel" />
            设计对比 <small>A / B</small>
          </button>
        </aside>
        <div className="dx-main">
          <div className="experiment-head">
            <div className="dx-heading dx-row">
              <div>
                <h1>{title}</h1>
                <span className="mx-sub" title={s.source}>
                  {s.source ? "已复制 · " + s.source : sub}
                </span>
              </div>
              <div>
                {ota ? (
                  <button onClick={() => set({ ...d, vid: 0, clamped: false })}>
                    恢复静态
                  </button>
                ) : (
                  !dist &&
                  !net && (
                    <button
                      onClick={() =>
                        set({
                          ...d,
                          out: Math.min(
                            d.vdd,
                            Math.max(0, m.signed(cs ? m.r.bias : m.r.x)),
                          ),
                        })
                      }
                    >
                      {cs ? "Vo = VB" : "匹配 VDS"}
                    </button>
                  )
                )}
                {!dist && (
                  <button
                    className="dx-play"
                    disabled={!!q && q.failures.some((n) => n.includes("KCL"))}
                    onClick={() => {
                      if (ota) onView("短路跨导");
                      else if (net) change("隔离");
                      else onView("原理图");
                      play(running ? null : 0);
                    }}
                  >
                    {running
                      ? "Ⅱ 停止"
                      : ota
                        ? "▷ 电流合成"
                        : net || id === "active"
                          ? "▷ 播放信号"
                          : id === "basic"
                            ? "▷ 建立过程"
                            : "▷ 扫描输出"}
                  </button>
                )}
              </div>
            </div>
            <MirrorActions
              d={d}
              m={m}
              set={set}
              locate={(key, plot) => {
                chartView.restore();
                bench.locate(key, plot);
              }}
              branch={branch}
            />
          </div>
          <ScopeSplit
            scope={"mirror/" + id}
            kind="network"
            chartOnly={chartView.enlarged}
            plot={tab === "分配" ? tab + d.branches.length : tab}
          >
            <div className="dx-stage">
              <section className="dx-schematic">
                <div className="dx-row dx-view">
                  <Seg value={view} set={onView} items={choices} />
                  <small className="mx-guide">
                    <Icon name="pointer" size={13} />
                    点节点调参
                  </small>
                  <span
                    className={"dx-status " + (errors.length ? "bad" : "")}
                    title={errors.join(" · ")}
                  >
                    {txt}
                  </span>
                </div>
                <svg
                  role="group"
                  aria-label="电流镜电路"
                  data-drawing={id}
                  viewBox={
                    q ||
                    net ||
                    dist ||
                    (d.circuit === "wide" &&
                      ["diode", "scale", "stack", "follower"].includes(d.bias))
                      ? "0 0 760 365"
                      : "80 0 630 365"
                  }
                  key={id + view}
                >
                  {q ? (
                    <OtaCircuit q={q} d={d} view={view} signal={signal} />
                  ) : net ? (
                    <NetworkCircuit d={d} m={m} ideal={ideal} view={view} />
                  ) : dist ? (
                    <Distribution d={d} m={m} />
                  ) : (
                    <MirrorCircuit
                      d={moving.d}
                      m={moving.m}
                      ac={view === "小信号"}
                      adaptive={adaptive}
                    />
                  )}
                </svg>
              </section>
              <div className="mx-strip">
                {q && a ? (
                  <>
                    <Reading target="wp" title="调 PMOS 镜像管宽度">
                      VF　{fmt(q.f, "V")}
                    </Reading>
                    <Reading target="vcm" title="调共模电压">
                      VP　{fmt(q.vp, "V")}
                    </Reading>
                    <Reading
                      target={d.clamped ? "out" : "vid"}
                      title={d.clamped ? "调输出钳位电压" : "调差模输入"}
                    >
                      {view === "短路跨导"
                        ? "Δiₒ  " +
                          fmt(a.gm === null ? null : a.gm * signal, "A")
                        : d.clamped
                          ? "输出净流 " + fmt(q.net, "A")
                          : "Vo  " + fmt(q.unique ? q.vo : null, "V")}
                    </Reading>
                    <Reading
                      target={d.small ? "gm" : "iss"}
                      title={d.small ? "调输入管跨导" : "调尾电流"}
                    >
                      Av　{fmt(a.gain)}
                    </Reading>
                  </>
                ) : dist ? (
                  <>
                    <Reading target="ref" title="调参考电流">
                      IREF　{fmt(d.ref, "A")}
                    </Reading>
                    <Reading target={branchKey(branch)} title="调选中支路倍数">
                      支路 {branch + 1}　{fmt(m.o.i, "A")}
                    </Reading>
                    <Reading target="out" title="调所有支路的输出电位">
                      Vout　{fmt(d.out, "V")}
                    </Reading>
                    <Reading target={branchKey(branch)} title="调选中支路倍数">
                      Σ nᵢ　{fmt(d.branches.reduce((a, b) => a + b, 0))} ×
                    </Reading>
                  </>
                ) : (
                  <>
                    <Reading target="ref" title="调参考电流">
                      IREF　{fmt(moving.d.ref, "A")}
                    </Reading>
                    <Reading
                      target={
                        adaptive ? "ref" : id === "wide" ? "out" : ratioKey(d)
                      }
                      title={
                        id === "wide"
                          ? "调输出电压"
                          : adaptive
                            ? "调参考电流"
                            : "调复制比例"
                      }
                    >
                      {adaptive
                        ? "ID₁　" + fmt(moving.m.r.bottom.current, "A")
                        : id === "wide"
                          ? "输出余量 " +
                            (unachievable
                              ? "—"
                              : fmt(Math.abs(margin) < 1e-8 ? 0 : margin, "V"))
                          : "比例　" + fmt(m.r.n) + " ×"}
                    </Reading>
                    <Reading target="w" title="调参考管宽度">
                      VOV₁　{fmt(moving.m.r.bottom.overdrive, "V")}
                    </Reading>
                    <Reading
                      target={cs && !byUpper ? biasKey(d) : "out"}
                      title={cs && !byUpper ? "调上管偏置" : "调输出电压"}
                    >
                      {cs ? (byUpper ? "M3 余量 " : "M2 余量 ") : "余量　"}
                      {fmt(moving.m.o.margin, "V")}
                    </Reading>
                  </>
                )}
              </div>
            </div>
            <MirrorPlot
              key={chartView.revision}
              sizeButton={chartView.button}
              d={id === "active" && tab === "信号" ? d : moving.d}
              m={id === "active" && tab === "信号" ? m : moving.m}
              q={q}
              a={a}
              tab={tab}
              change={change}
              set={(patch) => set({ ...d, ...patch })}
              phase={phase}
              ideal={ideal}
            />
          </ScopeSplit>
          <Formula
            key={id}
            level={s.level}
            show={bench.show}
            d={moving.d}
            m={moving.m}
            a={a}
            toDevice={toDevice}
            toAmp={toAmp}
            toDiff={sendDiff}
          />
        </div>
        <Controls
          d={d}
          m={moving.m}
          q={q}
          a={a}
          tab={tab}
          set={set}
          reset={() => {
            chartView.restore();
            bench.reset();
          }}
          history={bench}
          save={bench.save}
          saved={saved}
          toDevice={toDevice}
          ideal={ideal}
          toggle={bench.toggle}
        />
        {compare && (
          <Compare
            d={s}
            saved={saved}
            apply={bench.apply}
            close={() => open(false)}
          />
        )}
      </main>
    </Links.Provider>
  );
}
