import { useGraphView } from "../Experiment/useGraphView";
import { ScopeSplit } from "../ScopeSplit";
import { useCourseJump } from "../../courseJump";
import { PairActions, type PairTarget } from "../Experiment/Analog";
import { locateControl } from "../Experiment/locate";
import { Icon } from "../Icon";
import { publish } from "../../spectral/bridge";
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  analyzeDifferential,
  analyzeGilbert,
  defaultDiffDesign,
  guard,
  stacks,
} from "../../differential/solver";
import { buildDiffFormula } from "../../differential/formulas";
import { movingPoint } from "../../differential/stimulus";
import { fmt } from "../../amplifier/units";
import type {
  CrossLabTarget,
  DiffDesign,
  DiffExperimentId as Id,
  DiffPatches,
} from "../../differential/types";
import { experiments, DiffSidebar } from "./DiffSidebar";
import { DiffSchematic } from "./DiffSchematic";
import { DiffPlotDock, availableTabs } from "./DiffPlotDock";
import { DiffInspector } from "./DiffInspector";
import { DiffFormulaStage } from "./DiffFormulaStage";
import { DiffCompareModal } from "./DiffCompareModal";
import {
  createSession,
  editSession,
  freshDisplay,
  transfer,
  reveal,
  travel,
  sameDesign,
  type Display,
  type Field,
  type Session,
} from "./session";
import "../../styles/differential-lab.css";

export function DifferentialLab({
  visible,
  onCrossLab: go,
  handoff,
}: {
  handoff?: DiffDesign | null;
  visible: boolean;
  onCrossLab: (t: CrossLabTarget) => void;
}) {
  const [bank, store] = useState<Partial<Record<Id, Session>>>(() => ({
    basic: createSession("basic"),
  }));
  const [id, select] = useState<Id>("basic");
  const [slots, save] = useState<
    ({ d: DiffDesign; display: Display } | null)[]
  >([null, null]);
  const saved = slots.map((slot) => slot?.d ?? null);
  const [comparing, compare] = useState(false);
  const [phase, seek] = useState<number | null>(null);
  const [playing, play] = useState(false);
  const [focus, target] = useState<{ key: Field } | null>(null);
  const chartView = useGraphView(id, visible && !comparing);
  const [start, aim] = useState<{ key: PairTarget } | null>(null);
  const [active, highlight] = useState<Field>();
  const host = useRef<HTMLElement>(null);
  const batch = useRef<number | undefined>(undefined);
  const sequence = useRef(0);
  const current = bank[id]!;
  const { d, display, beforeTransfer } = current;
  const { view } = display;
  const tabs = availableTabs(d);
  const tab = display.tab && tabs.includes(display.tab) ? display.tab : tabs[0];
  const base = useMemo(() => analyzeDifferential(d), [d]);
  // The multiplier graph uses an independent, zero-offset sinusoidal control.
  // Follow that control when the user scrubs it without changing the saved DC bias.
  const multiplier = id === "gilbert" && tab === "乘法" && phase !== null;
  const a = useMemo(
    () =>
      multiplier
        ? {
            ...base,
            gilbert: analyzeGilbert(
              {
                ...d,
                gilbertMode: "differential",
                values: {
                  ...d.values,
                  gilbertVctrl:
                    d.values.gilbertVctrlAmp * Math.sin(2 * Math.PI * phase!),
                },
              },
              base.eff,
            ),
          }
        : base,
    [d, base, multiplier, phase],
  );
  const f = useMemo(() => buildDiffFormula(d, a), [d, a]);

  useEffect(() => {
    const v = base.eff;
    publish("Differential", {
      gm: (v.gm1 + v.gm2) / 2,
      rd: v.rd1,
      ro: v.ro1,
      rss: v.rss,
      cp: v.cp,
      mis: v.rd2 / v.rd1 - 1,
      vid: d.values.vdiff,
    });
  }, [base, d]);

  const { values: v, patches: p } = d,
    gil = id === "gilbert",
    sig = tab === "波形" || id === "signals" || id === "common-mode",
    step = tab === "阶跃";
  const t = phase === null || gil ? a.point : movingPoint(d, a, phase, tab);
  const invalid = phase === null ? a.icmr.warnings : guard(d, a.eff, t).errors;
  const note = gil
    ? multiplier
      ? "双正弦 · 瞬时电流分配"
      : "三对平方律 · 不校验堆叠偏置"
    : a.matrix.status !== "ok"
      ? "节点无唯一解"
      : (invalid[0] ??
        (stacks(d).biased
          ? "目标共模 · 局部线性预测"
          : step
            ? "归一化 · 20 mV 共模阶跃"
            : phase !== null && sig
              ? "零差模 · 小信号增量"
              : t.fullySteered
                ? "完全转向 · 单管截止"
                : "饱和区预测"));
  const ratio = gil
    ? a.gilbert.iss1 / v.iss
    : t.id1 / Math.max(1e-15, t.id1 + t.id2);
  const allowPlay = gil
    ? tab === "乘法"
    : !p.pseudoDiff &&
      (!sig || d.load === "resistor") &&
      (!step ||
        (!p.body && !p.clm && !p.mismatch && !p.rs && d.load === "resistor"));
  const canPlay = allowPlay && a.matrix.status === "ok";

  function stop() {
    play(false);
    seek(null);
  }
  function apply(k: Id, fn: (s: Session) => Session) {
    store((old) => ({ ...old, [k]: fn(old[k] ?? createSession(k)) }));
  }
  function update(n: DiffDesign) {
    stop();
    const group = batch.current;
    apply(n.experiment, (s) => editSession(s, n, group));
  }
  function show(options: Partial<Display>) {
    apply(id, (s) => ({ ...s, display: { ...s.display, ...options } }));
  }
  function change(key: string) {
    stop();
    show({ tab: key });
  }
  function choose(k: Id) {
    chartView.restore();
    stop();
    highlight(undefined);
    target(null);
    resetScroll();
    select(k);
    apply(k, (s) => s);
  }
  useCourseJump("differential-lab", (k) => {
    if (Object.hasOwn(experiments, k)) choose(k as Id);
  });
  function load(n: DiffDesign, display = freshDisplay()) {
    choose(n.experiment);
    apply(n.experiment, (s) => editSession(s, n, undefined, display));
  }
  function move(redo = false) {
    stop();
    highlight(undefined);
    target(null);
    apply(id, (s) => travel(s, redo));
  }
  function jump(key: Field) {
    stop();
    apply(id, (s) => ({ ...s, display: reveal(s.display, key) }));
    highlight(key);
    target({ key });
  }
  function locate(key: PairTarget, chart: string) {
    chartView.restore();
    stop();
    apply(id, (s) => {
      const display =
        key === "load" || key === "stack"
          ? { ...s.display, groups: { ...s.display.groups, [key]: true } }
          : key === "pseudoDiff"
            ? s.display
            : reveal(s.display, key);
      return {
        ...s,
        display: {
          ...display,
          zoom: false,
          tab: tabs.includes(chart) ? chart : tabs[0],
          ...(id === "signals" ? { wave: "相减" as const } : {}),
          ...(id === "frequency" ? { frequency: "CMRR" as const } : {}),
        },
      };
    });
    target(null);
    aim({ key });
  }
  useLayoutEffect(() => {
    if (!start) return;
    const { key } = start;
    const query = (selector: string) =>
      host.current?.querySelector<HTMLElement>(selector);
    if (key === "load" || key === "stack") {
      locateControl(
        query('[data-dx-group="' + key + '"] .dx-seg'),
        key === "load" ? "button:last-child" : undefined,
      );
      highlight(undefined);
    } else if (
      key !== "pseudoDiff" &&
      locateControl(query('[data-field="' + key + '"]'))
    ) {
      highlight(key);
    } else {
      const patch = key.startsWith("delta") ? "mismatch" : key;
      locateControl(query('[data-diff-patch="' + patch + '"]'));
      highlight(undefined);
    }
    aim(null);
  }, [start]);
  function showPatch(key: keyof DiffPatches) {
    const small = d.paramMode === "small-signal";
    const field: Partial<Record<keyof DiffPatches, Field>> = {
      rs: "rs",
      rss: "rss",
      cp: "cp",
      mismatch: d.load === "resistor" ? "deltaRdPct" : "deltaGmPct",
      clm: small ? "ro" : "lambda",
      body: small ? "gmb" : "gamma",
    };
    const k = field[key];
    if (k) jump(k);
  }
  function scrollTo(section: string) {
    host.current
      ?.querySelector<HTMLElement>(section)
      ?.scrollIntoView({ block: "start" });
  }
  function resetScroll() {
    host.current?.scrollTo(0, 0);
    host.current?.querySelector(".dx-main")?.scrollTo(0, 0);
    host.current?.querySelector(".dx-right .dx-scroll")?.scrollTo(0, 0);
  }
  useLayoutEffect(() => {
    if (!focus) return;
    const field = host.current?.querySelector<HTMLElement>(
      '[data-field="' + focus.key + '"]',
    );
    if (!field) {
      const patch =
        focus.key === "rss"
          ? "rss"
          : focus.key.startsWith("delta")
            ? "mismatch"
            : null;
      const option =
        patch &&
        host.current?.querySelector<HTMLButtonElement>(
          '[data-diff-patch="' + patch + '"]',
        );
      if (option) {
        option.scrollIntoView({ block: "nearest" });
        option.focus({ preventScroll: true });
      }
      return;
    }
    field?.scrollIntoView({ block: "nearest" });
    field
      ?.querySelector<HTMLInputElement>("input:not([type=range])")
      ?.focus({ preventScroll: true });
  }, [focus]);
  useLayoutEffect(() => {
    if (!handoff) return;
    stop();
    highlight(undefined);
    target(null);
    resetScroll();
    select(handoff.experiment);
    apply(handoff.experiment, (s) => transfer(s, handoff));
  }, [handoff]);
  useEffect(() => {
    if (!visible || !playing || comparing) return;
    const start = performance.now() - (phase ?? 0) * 6000;
    const timer = window.setInterval(
      () => seek(((performance.now() - start) % 6000) / 6000),
      42,
    );
    return () => clearInterval(timer);
  }, [visible, playing, comparing]);
  useEffect(() => {
    if (!visible || comparing) return;
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || !(e.ctrlKey || e.metaKey)) return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          e.target.matches("textarea,select,input[data-editing]") ||
          (e.target.matches("input:not([type=range])") &&
            !host.current?.contains(e.target)))
      )
        return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      e.preventDefault();
      move(e.shiftKey || k === "y");
    }
    function end() {
      batch.current = undefined;
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("blur", end);
    return () => {
      end();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("blur", end);
    };
  }, [visible, comparing, id]);

  function togglePlay() {
    show({
      view: "original",
      ...(sig && tab !== "波形" && tabs.includes("波形")
        ? { tab: "波形" }
        : {}),
    });
    if (playing && !gil && !sig && !step)
      update({ ...d, values: { ...v, vdiff: t.vdiff } });
    else {
      if (!playing) seek(phase ?? 0);
      play(!playing);
    }
  }
  const showBias = phase !== null && !playing;
  return (
    <main
      className="differential-lab dx-workbench"
      aria-label="Differential Lab 差分实验室"
      ref={host}
      onPointerDownCapture={(ev) => {
        const el = ev.target as Element;
        batch.current = el.closest("input[type=range],.dx-graph svg")
          ? ++sequence.current
          : undefined;
      }}
      onFocusCapture={(ev) => {
        const field = (ev.target as Element).closest<HTMLElement>(
          "[data-field]",
        )?.dataset.field;
        if (field) highlight(field as Field);
      }}
    >
      <DiffSidebar d={d} set={update} select={choose} reveal={showPatch} />
      <div className="dx-main">
        <div className="experiment-head">
          <div className="dx-heading dx-row">
            <h1 title={experiments[id][1]}>{experiments[id][0]}</h1>
            <div className="dx-tools">
              {beforeTransfer && !sameDesign(beforeTransfer.d, d) && (
                <button
                  className="dx-previous"
                  title="恢复上次接收外部参数之前的设计"
                  onClick={() => load(beforeTransfer.d, beforeTransfer.display)}
                >
                  接收前设计
                </button>
              )}
              {!gil && id !== "basic" && (
                <button
                  onClick={() => update({ ...d, values: { ...v, vdiff: 0 } })}
                >
                  差模归零
                </button>
              )}
              {showBias && (
                <button onClick={stop}>{gil ? "清除游标" : "返回偏置"}</button>
              )}
              {allowPlay && (
                <button
                  className="dx-play"
                  disabled={!canPlay}
                  onClick={togglePlay}
                >
                  {playing
                    ? "Ⅱ 暂停"
                    : showBias
                      ? "▷ 继续"
                      : step
                        ? "▷ 阶跃演示"
                        : sig || gil
                          ? "▷ 播放波形"
                          : "▷ 扫描输入"}
                </button>
              )}
              <div className="dx-history">
                <button
                  disabled={!current.past.length}
                  aria-label="撤销"
                  title="撤销 · Ctrl Z"
                  onClick={() => move()}
                >
                  <Icon name="undo" />
                </button>
                <button
                  disabled={!current.future.length}
                  aria-label="重做"
                  title="重做 · Ctrl Y"
                  onClick={() => move(true)}
                >
                  <Icon name="redo" />
                </button>
                <button
                  className="dx-reset"
                  title="重置当前实验"
                  onClick={() => load(defaultDiffDesign(id))}
                >
                  重置
                </button>
              </div>
              <button
                className="dx-to-input"
                onClick={() => scrollTo(".dx-right")}
              >
                调参 ↓
              </button>
            </div>
          </div>
          <PairActions
            locate={locate}
            d={d}
            a={a}
            t={t}
            set={update}
            running={phase !== null}
          />
        </div>
        <ScopeSplit
          scope={"pair/" + id}
          kind="network"
          chartOnly={chartView.enlarged && !display.zoom}
          expanded={display.zoom}
          plot={tab}
        >
          <div className="dx-stage">
            <DiffSchematic
              key={id}
              d={d}
              a={a}
              t={t}
              view={view}
              setView={(view) => {
                stop();
                show({ view });
              }}
              go={go}
              links={f.crossLinks}
              note={note}
              jump={jump}
              active={active}
              zoom={display.zoom}
              expand={(zoom) => show({ zoom })}
            />
            <div className="dx-distribution">
              {step ? (
                <span>
                  {phase === null
                    ? "点击阶跃演示"
                    : phase < 1 / 7
                      ? "平衡偏置"
                      : phase < 0.26
                        ? "VGS 上升 · 电流增加"
                        : phase < 0.65
                          ? "尾节点充电 · VP 上升"
                          : "VGS 回落 · 新平衡"}
                </span>
              ) : (
                <span>
                  {gil ? "A" : "ID₁"}　{(ratio * 100).toFixed(1)}%
                </span>
              )}
              <div>
                <i style={{ width: ratio * 100 + "%" }} />
                <b />
              </div>
              <span>
                {((1 - ratio) * 100).toFixed(1)}%　{gil ? "B" : "ID₂"}
              </span>
              <strong>
                {gil
                  ? "ΔIₛₛ  " + fmt(a.gilbert.iss1 - a.gilbert.iss2, "A")
                  : "ΔI  " + fmt(t.idiff, "A")}
              </strong>
            </div>
          </div>
          <DiffPlotDock
            key={chartView.revision}
            sizeButton={chartView.button}
            d={d}
            a={a}
            t={t}
            tab={tab}
            change={change}
            set={update}
            phase={phase}
            saved={saved}
            display={display}
            show={show}
            jump={jump}
            scrub={
              canPlay
                ? (n) => {
                    play(false);
                    seek(n);
                    show({ view: "original" });
                  }
                : undefined
            }
          />
        </ScopeSplit>
        <DiffFormulaStage
          key={id}
          a={a}
          f={f}
          go={go}
          level={display.level}
          show={(level) => show({ level })}
        />
      </div>
      <DiffInspector
        d={d}
        a={a}
        set={update}
        save={(i) =>
          save((s) =>
            s.map((old, k) =>
              i === k ? structuredClone({ d, display }) : old,
            ),
          )
        }
        saved={saved}
        compare={() => compare(true)}
        device={f.crossLinks[0]}
        go={go}
        tab={tab}
        display={display}
        show={show}
        jump={jump}
        active={active}
        canvas={() => scrollTo(".dx-left")}
      />
      {comparing && (
        <DiffCompareModal
          current={d}
          savedA={saved[0]}
          savedB={saved[1]}
          onApply={(n) => load(n, slots.find((slot) => slot?.d === n)?.display)}
          onClose={() => compare(false)}
        />
      )}
    </main>
  );
}
