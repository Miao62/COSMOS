import { locateControl } from "../Experiment/locate";
import { ScopeSplit } from "../ScopeSplit";
import { useCourseJump } from "../../courseJump";
import { SpectralActions, Factors } from "../Experiment/SpectralActions";
import { ordered, poleFrequency } from "../Experiment/operations";
import {
  Fragment,
  useState,
  useMemo,
  useEffect,
  useRef,
  useLayoutEffect,
} from "react";
import {
  init,
  type Chapter,
  type Result,
  type Plot,
} from "../../spectral/catalog";
import { eng as E, abs, TAU } from "../../spectral/math";
import type { Params, FrequencyPatch } from "../../spectral/frequency";
import { frequencyView, noiseView, feedbackView } from "../../spectral/views";
import { snapshots, publish } from "../../spectral/bridge";
import {
  axis,
  nearest,
  onCurve,
  start,
  travel,
  record,
  parameter,
  type Design,
  type History,
} from "../../spectral/interaction";
import { choices, spec, Slider, PatchEditor } from "./Controls";
import { Scope, Plane, colors } from "./Plot";
import { Circuit } from "./Circuit";
import { Icon } from "../Icon";
import {
  organize,
  canOverlay,
  metricAction,
  formulaMap,
  terms,
  explainLabel,
  lessonLink,
  rcSlope,
} from "./guide";
import "../../styles/spectral.css";
import "../../styles/spectral-workbench.css";
const chapters = { frequency: "06", noise: "07", feedback: "08" },
  names = { frequency: "Frequency", noise: "Noise", feedback: "Feedback" };
const origins = [
  "Device",
  "Amplifier",
  "Differential",
  "Mirror",
  "OTA",
  "Frequency",
  "Noise",
  "Feedback",
];
type Panel = "参数" | "读数" | "贡献";
type Cursor = { x: number; locked: boolean; ratio?: number };
type Scene = {
  h: History;
  saved?: { d: Design; r: Result };
  view: string;
  tab: string;
  panel: Panel;
  cursors: Record<string, Cursor>;
  highlight: number;
  part: number;
  hideBefore?: boolean;
  groups?: Record<string, boolean>;
};
const firstTab = (id: string) => (id === "pz" ? "s 平面" : "电路");
const scene = (id: string): Scene => {
  const h = start(id),
    cursors: Scene["cursors"] = {};
  if (id === "rc")
    cursors.Hz = { x: poleFrequency(h.now), ratio: 1, locked: true };
  if (id === "pz") cursors.Hz = { x: h.now.ps[0].hz, locked: true };
  return {
    h,
    view: firstTab(id),
    tab: id === "resistor" ? "ASD" : id === "single" ? "输入折算" : "",
    panel: "参数",
    cursors,
    highlight: -1,
    part: -1,
  };
};
function calculate(ch: Chapter, id: string, d: Design) {
  if (ch === "frequency") return frequencyView(id, d.p, d.ps, d.sel);
  if (ch === "noise") return noiseView(id, d.p);
  return feedbackView(id, d.p);
}
export function visibleControls(
  keys: string,
  id: string,
  p: Params,
  no: boolean,
) {
  return (
    keys +
    (id === "single" && p.amp === 4 ? " zs cs" : "") +
    (no && id !== "stats" ? " temp low highF sig budget" : "")
  )
    .split(" ")
    .filter(
      (k) =>
        !(
          (k === "fp2" && !p.multi) ||
          (k === "fb" && !p.dynamic) ||
          (k === "gm" && p.bias) ||
          (k === "id" && id === "mos" && !p.bias) ||
          (k === "corner" && !p.pink) ||
          (k === "K" && id === "mos" && !p.flickerOn) ||
          (k === "b" && id === "virtual" && !p.virtual) ||
          (id === "single" &&
            ((k === "rd" && [1, 2, 3].includes(p.amp)) ||
              (k === "gs" && (!p.full || p.amp !== 5)) ||
              (["K", "cox", "w", "l"].includes(k) && !p.full && p.amp !== 0) ||
              (["ro2", "gm2"].includes(k) && [0, 4].includes(p.amp)) ||
              (k === "gmb" && p.amp < 4) ||
              (["ro", "ro2"].includes(k) && !p.full && p.amp !== 5)))
        ),
    );
}
export function Spectral({ ch, visible }: { ch: Chapter; visible: boolean }) {
  const entries = useMemo(() => ordered(ch), [ch]),
    lessons = entries.map((x) => x.lesson),
    no = ch === "noise",
    freq = ch === "frequency";
  const [i, pick] = useState(0),
    [id, title, cn, keys, formula, lesson] = lessons[i];
  const [bank, store] = useState<Record<string, Scene>>(() =>
    Object.fromEntries(lessons.map(([k]) => [k, scene(k)])),
  );
  const [hover, light] = useState(""),
    [open, expand] = useState(false),
    [stop, pause] = useState(false),
    [message, tell] = useState(""),
    [large, zoom] = useState(false),
    [canvas, maximize] = useState(false);
  const right = useRef<HTMLDivElement>(null),
    scroll = useRef<Record<string, number>>({}),
    batch = useRef(0);
  const [activeControl, active] = useState(""),
    [target, jumpTo] = useState<{ key: string } | null>(null);
  function jump(key: string) {
    const group = groups.find((x) => x.fold && x.keys.includes(key));
    ui({
      panel: "参数",
      ...(group ? { groups: { ...current.groups, [group.name]: true } } : {}),
    });
    jumpTo({ key });
  }
  function locate(key: string, title: string) {
    expand(false);
    zoom(false);
    maximize(false);
    const plot = r.plots.find((t) => t.title === title) ?? r.plots[0];
    ui({ tab: plot?.title ?? "", part: -1, highlight: -1 });
    jump(key);
  }
  const current = bank[id],
    { h, saved: base, part } = current,
    d = h.now,
    { p, ps, sel } = d;
  const r = useMemo(() => calculate(ch, id, d), [id, d, ch]);
  const q = r.plots.find((t) => t.title === current.tab) ?? r.plots[0],
    root = r.roots[sel];
  const views = [
    ...(id === "pz" ? ["拆解 H(s)"] : ["电路"]),
    ...(id === "cs" ? ["交流等效"] : []),
    ...(id === "ota" ? ["相量"] : []),
    ...(id === "topology" ? ["阻抗测试"] : []),
    ...(r.roots.length || id === "pz" ? ["s 平面"] : []),
    ...(r.table ? ["数值表"] : []),
  ];
  const view = views.includes(current.view) ? current.view : views[0],
    plane = view === "s 平面",
    equiv = ["交流等效", "相量", "阻抗测试"].includes(view);
  const panel = current.panel === "贡献" && !r.parts ? "参数" : current.panel;
  const controls = useMemo(
    () => visibleControls(keys, id, p, no),
    [keys, id, p, no],
  );
  const key = axis(q),
    rawCursor = current.cursors[key],
    cursor =
      id === "rc" && rawCursor?.ratio
        ? { ...rawCursor, x: poleFrequency(d) * rawCursor.ratio }
        : rawCursor;
  const idx = q
    ? nearest(
        q.x,
        cursor?.x ?? (key === "Hz" ? 1e5 : q.x[Math.floor(q.x.length / 2)]),
      )
    : 0;
  const point =
      q && cursor?.locked
        ? Math.min(q.x.at(-1)!, Math.max(q.x[0], cursor.x))
        : (q?.x[idx] ?? 1e5),
    probe = key === "Hz" ? point : (current.cursors.Hz?.x ?? 1e5);
  const focus =
    q?.title.startsWith("PSD") && part >= 0 ? part + 1 : current.highlight;
  const primary = q?.lines[focus] ?? q?.lines[0];
  const nval =
    no && q?.title.startsWith("PSD") && q.unit === "dB"
      ? E(
          10 ** (onCurve(q, primary!.y, point) / 20),
          id === "mirrorNoise" ? "A/√Hz" : "V/√Hz",
        )
      : null;
  const table = r.table;
  function update(fn: (s: Scene) => Scene) {
    store((all) => ({ ...all, [id]: fn(all[id]) }));
  }
  function ui(fields: Partial<Scene>) {
    update((s) => ({ ...s, ...fields }));
  }
  function edit(
    fn: (before: Design) => Design,
    fields: Partial<Scene> = {},
    drag = false,
  ) {
    const token = drag ? batch.current : undefined;
    update((s) => ({ ...s, ...fields, h: record(s.h, fn(s.h.now), token) }));
    tell("");
  }
  function setCursor(x?: number, locked?: boolean) {
    update((s) => ({
      ...s,
      cursors: {
        ...s.cursors,
        [key]: {
          x: x ?? point,
          locked: locked ?? s.cursors[key]?.locked ?? false,
        },
      },
    }));
  }
  function plot(v: Plot) {
    ui({ tab: v.title, highlight: -1, part: -1 });
  }
  function emphasize(j: number) {
    if (r.parts && q?.title.startsWith("PSD"))
      ui({
        highlight: j > 0 && j <= r.parts.length ? -1 : j,
        part: j > 0 && j <= r.parts.length ? j - 1 : -1,
      });
    else ui({ highlight: j });
  }
  function choose(j: number) {
    ui({
      part: j,
      highlight: -1,
      tab: r.plots.find((t) => t.title.startsWith("PSD"))?.title ?? "",
      panel: "贡献",
    });
  }
  function move(redo: boolean) {
    update((s) => ({ ...s, h: travel(s.h, redo), part: -1, highlight: -1 }));
    light("");
    tell("");
  }
  function dismiss() {
    expand(false);
    zoom(false);
    maximize(false);
    tell("");
    light("");
    active("");
  }
  useEffect(() => {
    if (!visible) return;
    const keydown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector(".splash,.backdrop,dialog[open]")
      )
        return;
      if (
        (e.target as HTMLElement)?.matches(
          "input:not([type=range]),textarea,select,[contenteditable]",
        )
      )
        return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "y")) {
        e.preventDefault();
        move(k === "y" || e.shiftKey);
      }
      if (k === "escape") {
        if (open) expand(false);
        else if (large) zoom(false);
        else if (canvas) maximize(false);
        else if (cursor?.locked) setCursor(undefined, false);
        else ui({ part: -1, highlight: -1 });
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [visible, id, key, open, large, canvas, cursor, point]);
  const scrollKey = id + "/" + panel;
  useLayoutEffect(() => {
    if (!target && right.current && visible)
      right.current.scrollTop = scroll.current[scrollKey] ?? 0;
  }, [scrollKey, visible]);
  // Restore the inspector's scroll position first, then reveal the target.
  useLayoutEffect(() => {
    if (!target) return;
    const field = right.current?.querySelector<HTMLElement>(
      '[data-control="' + target.key + '"]',
    );
    if (locateControl(field)) active(target.key);
    jumpTo(null);
  }, [target]);
  useEffect(() => {
    if (!visible) return;
    const data = Object.fromEntries(
      controls.filter((k) => !choices[k]).map((k) => [k, p[k]]),
    );
    if (id === "mos" && p.bias) data.gm = (2 * p.id) / p.ov;
    if (id === "degen") {
      data.degRs = data.rs;
      delete data.rs;
    }
    if (id === "trade") {
      data.w *= p.m;
      data.id *= p.m;
      data.gm *= p.m;
      data.rd /= p.m;
    }
    // Keep values with different port dimensions out of the voltage-amplifier handoff.
    if (
      (id === "topology" && (p.ret || p.sense)) ||
      (id === "breaking" && p.injection)
    ) {
      delete data.a;
      delete data.b;
      delete data.x;
    }
    if (id === "mirrorNoise") {
      delete data.sig;
      delete data.budget;
    }
    publish(names[ch], data);
  }, [visible, id, p, controls, ch]);
  function change(k: string, v: number) {
    if (v === p[k]) return;
    const next = parameter(d, k, v);
    if (!next) {
      tell("所选矩阵的自变量不独立，已保留原矩阵。");
      return;
    }
    const fields =
      k === "flickerOn"
        ? { part: -1, highlight: -1 }
        : k === "amp"
          ? { part: -1, highlight: -1, tab: "" }
          : {};
    edit(() => next, fields, !choices[k]);
  }
  function importLab(n: string) {
    const data = snapshots[n];
    if (!data) {
      tell(
        n === "OTA"
          ? "请先在 09、10 或 12 章建立有效的共用 OTA 工作点。"
          : "先在 " + n + " Lab 选择工作点，再回到这里读取。",
      );
      return;
    }
    const next = { ...p },
      used: string[] = [];
    for (const k of controls) {
      if (
        choices[k] ||
        [
          "sig",
          "budget",
          "x",
          "a",
          "b",
          "m11",
          "m12",
          "m21",
          "m22",
          "m",
        ].includes(k)
      )
        continue;
      const v = data[id === "degen" && k === "rs" ? "degRs" : k],
        [label, , min, max] = spec(k, p, id);
      if (Number.isFinite(v) && v >= min && v <= max) {
        next[k] = v;
        used.push(label);
      }
    }
    if (used.length) edit((o) => ({ ...o, p: next }), { panel: "参数" });
    tell(
      used.length ? n + " → " + used.join(" · ") : "没有可读取的同名有效参数。",
    );
  }
  function chooseRoot(j: number) {
    const z = r.roots[j],
      index = z.index ?? j;
    update((s) => ({
      ...s,
      h: { ...s.h, now: { ...s.h.now, sel: index } },
      cursors: { ...s.cursors, Hz: { x: abs(z) / TAU, locked: true } },
      tab: id === "pz" ? s.tab : "",
      highlight: -1,
    }));
  }
  function patches(list: FrequencyPatch[], index: number, drag = false) {
    const t = list[index];
    const fields: Partial<Scene> = { highlight: -1 };
    if (t && !t.origin)
      fields.cursors = { ...current.cursors, Hz: { x: t.hz, locked: true } };
    if (!list.length) fields.tab = "";
    edit((o) => ({ ...o, ps: list, sel: index }), fields, drag);
  }
  function recall() {
    if (!base) return;
    edit(() => base.d, { part: -1, highlight: -1 });
  }
  function reset() {
    const defaults = scene(id);
    edit(() => defaults.h.now, {
      part: -1,
      highlight: -1,
      tab: defaults.tab,
      view: defaults.view,
      cursors: defaults.cursors,
      panel: "参数",
    });
    dismiss();
    scroll.current[id + "/参数"] = 0;
    right.current?.scrollTo(0, 0);
  }
  const before = h.past.at(-1);
  const eligible = canOverlay(id, before, d) && !base;
  // One calculation per committed design, even when a slider sends many events.
  const previous = useMemo(
    () => (eligible && before ? calculate(ch, id, before) : undefined),
    [eligible, id, ch, before],
  );
  const baseline = base
    ? canOverlay(id, base.d, d) || base.d === d
      ? base.r
      : undefined
    : !current.hideBefore
      ? previous
      : undefined;
  const manual = !!base;
  const reference = baseline?.plots.find((a) => a.title === q?.title);
  const config = { id, r, base: baseline, manual, jump, controls, p, active };
  const equation = r.formula ?? formula;
  const symbols = terms(equation, formulaMap(id, controls, p));
  const link = lessonLink(id, p);
  function follow() {
    if (!link) return;
    const { to, keys, extra } = link;
    const next = bank[to],
      j = lessons.findIndex((a) => a[0] === to);
    if (!next || j < 0) return;
    const dest = { ...next.h.now.p, ...extra };
    const nextDesign = { ...next.h.now, p: dest };
    let cursors = next.cursors;
    for (const k of keys) {
      const v = k === "gm" && id === "mos" && p.bias ? (2 * p.id) / p.ov : p[k];
      const [label, unit, min, max] = spec(k, dest, to);
      if (!choices[k] && (!Number.isFinite(v) || v < min || v > max)) {
        tell(
          label +
            " = " +
            E(v, unit) +
            " 超出「" +
            lessons[j][2] +
            "」范围，保留原值。",
        );
        return;
      }
      dest[k] = v;
    }
    if (to === "pz") {
      const hz = poleFrequency(d);
      if (hz > 1e12 || hz < 1) {
        tell("拐点超出工作台的 1 Hz 至 1 THz 范围。请调整 R 或 C。");
        return;
      }
      dest.gain = 1;
      nextDesign.ps = [{ pole: true, hz, right: false }];
      if (p.high)
        nextDesign.ps.push({ pole: false, hz, right: false, origin: true });
      nextDesign.sel = 0;
      cursors = { ...cursors, Hz: { x: hz, locked: true } };
    }
    const tab = to === "pz" ? "合成响应" : next.tab;
    store((all) => ({
      ...all,
      [to]: {
        ...next,
        tab,
        cursors,
        panel: "参数",
        part: -1,
        highlight: -1,
        h: record(next.h, nextDesign),
      },
    }));
    pick(j);
    dismiss();
    tell(
      "沿用「" +
        cn +
        "」的" +
        (to === "pz" ? "截止频率与取样方式" : "工作点") +
        "，可撤销。",
    );
  }
  function navigate(j: number) {
    if (i !== j) {
      pick(j);
      dismiss();
    }
  }
  useCourseJump(`${ch}-lab`, (k) => {
    const n = lessons.findIndex(([id]) => id === k);
    if (n >= 0) navigate(n);
  });
  const groups = organize(id, controls);
  const labelFor = (k: string) => {
    const [label, unit] = spec(k, p, id);
    return (
      choices[k]?.[0] ?? explainLabel(id, k, label) + " · " + E(p[k], unit)
    );
  };
  const atRoot = id === "pz" ? r.roots.find((z) => z.index === sel) : root;
  const cut =
    key === "Hz" && q?.log && q?.unit === "dB" && q?.bottom && atRoot
      ? abs(atRoot) / TAU
      : undefined;
  const shortcuts = base
    ? "已保存 A，可继续调参对比"
    : "保存当前设计并与后续调整对照";
  return (
    <div
      className={
        "sp-lab " +
        (stop ? "sp-paused " : "") +
        (large ? "sp-large" : canvas ? "sp-full-stage" : "")
      }
      data-chapter={ch}
      onPointerDownCapture={() => {
        batch.current++;
      }}
      onKeyDownCapture={(e) => {
        if (!e.repeat) batch.current++;
      }}
    >
      <aside className="al-side sp-nav">
        <section>
          <div className="st-book">
            <b>{chapters[ch]}</b>
            <div>
              <strong>
                {{ frequency: "频率响应", noise: "噪声", feedback: "反馈" }[ch]}
              </strong>
              <small>{names[ch]} Lab</small>
            </div>
          </div>
          {lessons.map(([k, t, c], j) => (
            <Fragment key={k}>
              {entries[j].group && (
                <div className="sp-group">{entries[j].group}</div>
              )}
              <button
                data-scene={k}
                className="al-model"
                aria-pressed={j === i}
                title={c + " · " + t}
                onClick={() => navigate(j)}
                onKeyDown={(e) => {
                  const direction = ["ArrowDown", "ArrowRight"].includes(e.key)
                    ? 1
                    : ["ArrowUp", "ArrowLeft"].includes(e.key)
                      ? -1
                      : 0;
                  if (!direction) return;
                  e.preventDefault();
                  const idx = (j + direction + lessons.length) % lessons.length;
                  const btn = e.currentTarget
                    .closest("section")
                    ?.querySelectorAll<HTMLButtonElement>("[data-scene]")[idx];
                  navigate(idx);
                  btn?.focus({ preventScroll: true });
                  btn?.scrollIntoView({ block: "nearest", inline: "nearest" });
                }}
              >
                <span className="sp-index">
                  {String(j + 1).padStart(2, "0")}
                </span>
                <span>
                  {c}
                  <small>{t}</small>
                </span>
                {i === j && <Icon name="right" size={13} />}
              </button>
            </Fragment>
          ))}
        </section>
        <section className="al-patches">
          <h3>
            读取工作点 <small>跨章</small>
          </h3>
          <select
            aria-label="读取其他实验室参数"
            value=""
            onChange={(e) => importLab(e.target.value)}
          >
            <option value="" disabled>
              从其他 Lab 读取…
            </option>
            {origins
              .filter((x) => x !== names[ch])
              .map((n) => (
                <option value={n} key={n}>
                  {n === "OTA" ? "OTA · 第一级" : n}
                </option>
              ))}
          </select>
        </section>
      </aside>

      <main className="sp-main">
        <div className="experiment-head">
          <header>
            <div>
              <h1>{cn}</h1>
              <span>{title}</span>
            </div>
            <div className="sp-buttons sp-history">
              <button title={shortcuts} onClick={() => ui({ saved: { d, r } })}>
                <Icon name="save" size={13} />
                {base ? "更新 A" : "快照 A"}
              </button>
              {base && (
                <>
                  <button onClick={recall}>恢复 A</button>
                  <button
                    aria-label="清除快照"
                    title="清除当前实验的快照"
                    onClick={() => ui({ saved: undefined })}
                  >
                    ×
                  </button>
                </>
              )}
              <button
                aria-label="撤销"
                title="撤销 · Ctrl Z"
                disabled={!h.past.length}
                onClick={() => move(false)}
              >
                <Icon name="undo" size={14} />
              </button>
              <button
                aria-label="重做"
                title="重做 · Ctrl Y"
                disabled={!h.future.length}
                onClick={() => move(true)}
              >
                <Icon name="redo" size={14} />
              </button>
              <button title="恢复本实验初始参数，可撤销" onClick={reset}>
                复位
              </button>
            </div>
          </header>
          <SpectralActions
            locate={locate}
            id={id}
            d={d}
            point={point}
            r={r}
            factor={cursor?.ratio}
            setFactor={(ratio) =>
              ui({
                cursors: {
                  ...current.cursors,
                  Hz: { ratio, x: ratio * poleFrequency(d), locked: true },
                },
              })
            }
            change={change}
            apply={(n) =>
              edit(
                () => n,
                id === "pz"
                  ? {
                      tab: "",
                      highlight: -1,
                      cursors: { Hz: { x: n.ps[0].hz, locked: true } },
                    }
                  : {},
              )
            }
            selectPlot={(name) => {
              const t = r.plots.find((v) => v.title.startsWith(name));
              if (t) plot(t);
            }}
          />
        </div>
        <ScopeSplit
          scope={ch + "/" + id}
          kind="spectral"
          expanded={large || canvas}
          lanes={q?.bottom ? 2 : 1}
          plot={q?.title}
        >
          <div className="sp-stage">
            <div className="sp-bar">
              <div className="sp-buttons">
                {views.map((t) => (
                  <button
                    key={t}
                    aria-pressed={t === view}
                    onClick={() => ui({ view: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <span>
                {view === "拆解 H(s)"
                  ? "点击因子定位 · dB 值和相位分别相加"
                  : id === "pz"
                    ? "拖动调频　·　× 极点　○ 零点"
                    : plane
                      ? "根位置 · 对数标度"
                      : no
                        ? "噪声传播示意"
                        : freq
                          ? ["gbw"].includes(id)
                            ? "AC · 小信号"
                            : "点击元件定位参数"
                          : [
                                "loop",
                                "loading",
                                "band",
                                "sensitivity",
                                "fbNoise",
                                "breaking",
                                "linearity",
                                "topology",
                              ].includes(id)
                            ? "点击 A 或 β 定位参数"
                            : "D · 反馈修正"}
              </span>
              {view === "电路" && (
                <button
                  title={stop ? "播放路径动画" : "暂停路径动画"}
                  onClick={() => pause(!stop)}
                >
                  <Icon name={stop ? "pulse" : "static"} size={15} />
                </button>
              )}
              <button
                type="button"
                aria-label={canvas ? "还原电路" : "放大电路"}
                title={canvas ? "还原布局 · Esc" : "放大电路"}
                onClick={() => maximize(!canvas)}
              >
                <Icon name={canvas ? "restore" : "fit"} size={15} />
              </button>
            </div>
            <div className="sp-diagram">
              {view === "拆解 H(s)" ? (
                <Factors
                  d={d}
                  probe={probe}
                  choose={(i) => {
                    const k = r.roots.findIndex((z) => z.index === i);
                    if (k >= 0) chooseRoot(k);
                  }}
                />
              ) : view === "数值表" && table ? (
                <table>
                  {/* rows are independent physical quantities */}
                  <tbody>
                    {table.map((row, j) => (
                      <tr key={j}>
                        {row.map((t, k) => (
                          <td key={k}>{t}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : plane ? (
                <Plane
                  roots={r.roots}
                  selected={sel}
                  choose={(_, j) => chooseRoot(j)}
                  probe={probe}
                  drag={
                    id === "pz"
                      ? (v) =>
                          patches(
                            ps.map((z, j) => (j === sel ? { ...z, hz: v } : z)),
                            sel,
                            true,
                          )
                      : undefined
                  }
                />
              ) : (
                <Circuit
                  {...{
                    id,
                    ch,
                    p,
                    r,
                    probe,
                    part,
                    change,
                    equiv,
                    controls,
                    jump,
                    activeControl,
                  }}
                  choose={choose}
                  focus={hover || root?.node || ""}
                />
              )}
            </div>
            {r.roots.length > 0 && (
              <div className="sp-roots">
                {r.roots.map((z, j) => (
                  <button
                    key={j}
                    aria-pressed={sel === (z.index ?? j)}
                    onClick={() => chooseRoot(j)}
                    title={E(z.re) + " + j" + E(z.im) + " rad/s"}
                  >
                    <b>{z.pole ? "×" : "○"}</b>
                    {z.node ? z.node + " · " : ""}
                    {z.re > 0 ? "RHP " : ""}
                    {E(abs(z) / TAU, "Hz", 3)}
                  </button>
                ))}
              </div>
            )}
            {r.warnings.map((t) => (
              <div className="sp-warning" key={t}>
                {t}
              </div>
            ))}
          </div>

          <div className="sp-chart">
            <div className="sp-bar">
              <div className="sp-buttons">
                {r.plots.map((v) => (
                  <button
                    key={v.title}
                    aria-pressed={v === q}
                    onClick={() => {
                      if (q !== v) plot(v);
                    }}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
              {nval && (
                <b
                  data-noise-readout={primary?.name}
                  title={primary?.name + " · 探针处幅度谱密度"}
                >
                  {primary?.name.includes("交叉") ? "√|交叉项|" : "ASD"}　{nval}
                </b>
              )}
              {ch === "feedback" && r.metrics.some((t) => t[0] === "D") && (
                <b>D = {r.metrics.find((t) => t[0] === "D")?.[1]}</b>
              )}
              {q && (
                <button
                  className="sp-fit"
                  aria-label={large ? "还原布局" : "放大曲线"}
                  title={large ? "还原布局 · Esc" : "放大曲线"}
                  onClick={() => zoom(!large)}
                >
                  <Icon name={large ? "restore" : "fit"} size={15} />
                </button>
              )}
            </div>
            {large &&
              r.warnings.map((n) => (
                <div key={n} className="sp-warning">
                  {n}
                </div>
              ))}
            {q ? (
              <Scope
                plot={q}
                emptyHint={
                  id === "pairNoise" &&
                  !p.mis &&
                  !p.vid &&
                  primary?.name.includes("尾源")
                    ? "两支路对称，尾源噪声抵消 · 试试 1% 失配"
                    : undefined
                }
                probe={point}
                set={(v) => setCursor(v)}
                locked={!!cursor?.locked}
                lock={(v) => setCursor(undefined, v)}
                focus={focus}
                emphasize={emphasize}
                baseline={reference}
                baselineLabel={manual ? "快照 A" : "修改前"}
                hiddenBefore={!!current.hideBefore}
                toggleBefore={
                  eligible
                    ? () => ui({ hideBefore: !current.hideBefore })
                    : undefined
                }
                corner={cut}
                slope={
                  id === "rc"
                    ? rcSlope(probe / poleFrequency(d), !!p.high)
                    : undefined
                }
              />
            ) : (
              <div className="sp-empty">
                {no ? (
                  <>
                    <span>请调整积分频带后查看频谱。</span>
                    <button className="sp-action" onClick={() => jump("low")}>
                      定位 fL / fH
                    </button>
                    <button
                      className="sp-action"
                      onClick={() => {
                        const { low, highF } = init(id);
                        edit((o) => ({ ...o, p: { ...o.p, low, highF } }));
                      }}
                    >
                      仅恢复频带
                    </button>
                  </>
                ) : (
                  "本组参数无法绘图。调整右侧参数，或用撤销返回上一步。"
                )}
              </div>
            )}
          </div>
        </ScopeSplit>
        <div className="sp-foot">
          <div className="sp-equation">
            <div className="sp-expression">
              {symbols.map(({ t, key: k }, i) =>
                k ? (
                  <button
                    key={i}
                    type="button"
                    className={activeControl === k ? "lit" : ""}
                    data-symbol={k}
                    title={"定位 " + labelFor(k)}
                    aria-label={"定位 " + labelFor(k)}
                    onFocus={() => active(k)}
                    onBlur={() => active("")}
                    onPointerEnter={() => active(k)}
                    onPointerLeave={() => active("")}
                    onClick={() => jump(k)}
                  >
                    {t}
                  </button>
                ) : (
                  t
                ),
              )}
            </div>
            <button
              className="sp-derive"
              aria-expanded={open}
              onClick={() => expand(!open)}
            >
              <small>
                公式与推导 <Icon name="chevron" size={14} />
              </small>
            </button>
          </div>
          {open && (
            <section>
              <p>{lesson}</p>
              {symbols.some((a) => a.key) && (
                <div className="sp-substitute">
                  {Array.from(
                    new Set(symbols.map((t) => t.key).filter(Boolean)),
                  ).map((k) => (
                    <button key={k} onClick={() => jump(k)}>
                      {labelFor(k)}
                    </button>
                  ))}
                </div>
              )}
              {r.notes.map((n, i) => (
                <p key={i}>{n}</p>
              ))}
              {r.roots.length > 0 && (
                <p>
                  根位置 · rad/s　
                  {r.roots
                    .map(
                      (z) =>
                        (z.pole ? "P " : "Z ") +
                        E(z.re) +
                        (z.im ? " + j" + E(z.im) : ""),
                    )
                    .join("　")}
                </p>
              )}
            </section>
          )}
        </div>
      </main>

      <aside className="al-right sp-right">
        <Readouts {...config} compact />
        {message && (
          <p role="status" className="sp-status">
            {message}
            <button aria-label="关闭提示" onClick={() => tell("")}>
              ×
            </button>
          </p>
        )}
        <div className="sp-inspect" role="group" aria-label="检查器">
          {(["参数", "读数", ...(r.parts ? ["贡献"] : [])] as Panel[]).map(
            (t) => (
              <button
                key={t}
                aria-pressed={panel === t}
                onClick={() => {
                  ui({ panel: t });
                  if (t === panel) right.current?.scrollTo(0, 0);
                }}
              >
                {t === "贡献" ? "噪声贡献" : t === "读数" ? "全部读数" : "参数"}
              </button>
            ),
          )}
        </div>
        <div
          onFocusCapture={(e) =>
            active(
              (e.target as HTMLElement).closest<HTMLElement>("[data-control]")
                ?.dataset.control ?? "",
            )
          }
          onBlurCapture={() => active("")}
          onPointerLeave={() => active("")}
          className="sp-scroll"
          key={scrollKey}
          ref={right}
          onScroll={(e) => {
            scroll.current[scrollKey] = e.currentTarget.scrollTop;
          }}
        >
          {panel === "读数" && <Readouts {...config} />}
          {panel === "贡献" && r.parts && (
            <section className="sp-parts">
              <h3>
                噪声贡献 <small>点击查看带内 RMS</small>
              </h3>
              {r.parts
                .map((t, i) => ({ ...t, i }))
                .sort((a, b) => b.share - a.share)
                .map((t) => (
                  <button
                    key={t.i}
                    aria-pressed={part === t.i}
                    onClick={() => choose(t.i === part ? -1 : t.i)}
                  >
                    <span>{t.name}</span>
                    <b>{E(100 * t.share, "%")}</b>
                    <i
                      style={{
                        width: Math.min(100, 100 * t.share) + "%",
                        background: colors[(t.i + 1) % 8],
                      }}
                    />
                    {t.i === part && (
                      <small>
                        <span>
                          输出 {E(t.value, id === "mirrorNoise" ? "A" : "V")}
                        </span>
                        <span>
                          输入 {E(t.input, id === "mirrorNoise" ? "A" : "V")}
                        </span>
                      </small>
                    )}
                  </button>
                ))}
            </section>
          )}
          {panel === "参数" && (
            <>
              {id === "pz" && (
                <PatchEditor
                  ps={ps}
                  change={patches}
                  i={sel}
                  select={(j) => {
                    const k = r.roots.findIndex((z) => z.index === j);
                    if (k >= 0) chooseRoot(k);
                  }}
                />
              )}
              <div className="sp-groups">
                {groups.map(({ name, keys, fold }, j) => {
                  const knobs = keys.map((k) => (
                    <Slider
                      key={id + k + (k.startsWith("m") ? p.basis : "")}
                      k={k}
                      p={p}
                      id={id}
                      on={change}
                      focus={(node) => {
                        active(node ? k : "");
                        light(node);
                      }}
                    />
                  ));
                  return fold ? (
                    <details
                      className="sp-fold"
                      key={name}
                      open={current.groups?.[name] ?? false}
                      onToggle={(e) => {
                        const open = e.currentTarget.open;
                        if (open !== !!current.groups?.[name])
                          update((s) => ({
                            ...s,
                            groups: { ...s.groups, [name]: open },
                          }));
                      }}
                    >
                      <summary>
                        {name}{" "}
                        <small>
                          {keys
                            .map((k) => choices[k]?.[0] ?? spec(k, p, id)[0])
                            .join(" · ")}
                        </small>
                      </summary>
                      {knobs}
                    </details>
                  ) : (
                    <section key={name}>
                      <h3>
                        {name}
                        {!j && <small>点击数值精调</small>}
                      </h3>
                      {knobs}
                    </section>
                  );
                })}
                {link && (
                  <button
                    className="sp-handoff"
                    data-follow={link.to}
                    onClick={follow}
                    title={
                      "带入" +
                      lessons.find((x) => x[0] === link.to)?.[2] +
                      "，可撤销"
                    }
                  >
                    {link.caption} <Icon name="right" size={14} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
const primary: Record<string, string[]> = {
  cs: ["A₀", "−3 dB"],
  topology: ["Zin · CL", "Zout · CL"],
  ktc: ["平衡 RMS", "带内解析"],
  single: ["输出 RMS", "逐频折算"],
  loop: ["A꜀ₗ", "D"],
  cas: ["A₀", "−3 dB"],
  gbw: ["单级 GBW", "−3 dB"],
  cg: ["A₀", "−3 dB"],
  ota: ["A₀", "−3 dB"],
  pz: ["A₀", "高频斜率"],
  trade: ["功耗", "逐频折算"],
  degen: ["完整 D", "A꜀ₗ"],
  mos: ["√Sv · 热", "拐角频率"],
  mirrorNoise: ["输出 RMS", "逐频折算"],
  band: ["开环 BW", "闭环 BW"],
};
function Readouts({
  id,
  r,
  base,
  manual,
  jump,
  controls,
  p,
  active,
  compact = false,
}: {
  id: string;
  r: Result;
  base?: Result;
  manual: boolean;
  jump: (k: string) => void;
  active: (k: string) => void;
  controls: string[];
  p: Params;
  compact?: boolean;
}) {
  const names = primary[id] ?? [];
  const picked = names.flatMap((n) => r.metrics.filter((v) => v[0] === n));
  const metrics = compact
    ? picked.length === 2
      ? picked
      : r.metrics.slice(0, 2)
    : r.metrics;
  return (
    <section className={compact ? "sp-summary" : ""}>
      {!compact && (
        <h3>
          实时读数{" "}
          <small>
            {base ? (manual ? "对比快照 A" : "对比修改前") : "点击定位参数"}
          </small>
        </h3>
      )}
      {metrics.length ? (
        <div className="sp-read">
          {metrics.map(([n, t], i) => {
            const k = metricAction(id, n, controls);
            const label = k
              ? (choices[k]?.[0] ?? explainLabel(id, k, spec(k, p, id)[0]))
              : "";
            const data = (
              <>
                <small>{n}</small>
                <b>{t}</b>
                {!base && compact && (
                  <small className="sp-origin">
                    {k
                      ? "调节 " + (choices[k]?.[0] ?? spec(k, p, id)[0]) + " ↗"
                      : "实时值"}
                  </small>
                )}
                {base && (
                  <small>
                    {manual ? "A" : "原"}　
                    {base.metrics.find((v) => v[0] === n)?.[1] ?? "—"}
                  </small>
                )}
              </>
            );
            if (!k) return <div key={i}>{data}</div>;

            return (
              <button
                type="button"
                key={i}
                data-readout={k}
                title={"调节" + label}
                aria-label={n + " " + t + "，定位" + label}
                onPointerEnter={() => active(k)}
                onPointerLeave={() => active("")}
                onClick={() => jump(k)}
              >
                {data}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="sp-warning">{r.warnings[0] ?? "暂时无法计算"}</div>
      )}
    </section>
  );
}
