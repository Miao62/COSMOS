import { hasCurveChange } from "../../studio/chart";
import { Modes } from "./Modes";
import { FirstMove } from "./FirstMove";
import { ScopeSplit } from "../ScopeSplit";
import { useActiveTrack } from "../useActiveTrack";
import {
  useState,
  useRef,
  useMemo,
  useEffect,
  useLayoutEffect,
  type ReactNode,
} from "react";
import {
  type Chapter,
  type Lesson,
  type Transfer,
  type Ctx,
  type Model,
  type Patch,
  type Action,
  type Params,
} from "../../studio/types";
import {
  adjust,
  eventIndex,
  probeValue,
  sharedScale,
  cursorIndex,
  editSession,
  same,
  travelSession,
  snap,
  type Session,
  type Saved,
} from "../../studio/state";
import { publish, snapshots } from "../../spectral/bridge";
import { operating } from "../../analog/operating";
import { dashboard } from "../../analog/chain";
import { Icon } from "../Icon";
import { Modal } from "../Modal";
import { Actions, Controls, LinkedFormula, Metrics, print } from "./Controls";
import { Figure } from "./Figure";
import { Changes } from "./Changes";
import { Plot } from "./Plot";

type Props = {
  chapter: Chapter;
  lesson: Lesson;
  session: Session;
  update: (fn: (s: Session) => Session) => void;
  choose: (l: Lesson) => void;
  send: (t: Transfer) => void;
};
const compute = (l: Lesson, p: Params) => {
  try {
    return { model: l.solve(p), error: "" };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      model: null,
    };
  }
};
function makeTerms(m: Model) {
  const terms = { ...m.terms };
  for (const c of m.controls) {
    const word = c.label.split(" ").at(-1)!;
    if (
      word.length > 1 &&
      word.length <= 9 &&
      /[A-Za-z]/.test(word) &&
      m.formula.includes(word) &&
      !(word in terms)
    )
      terms[word] = c.focus ?? c.key;
  }
  return terms;
}
export function Bench({
  chapter,
  lesson: l,
  session: s,
  update,
  choose,
  send,
}: Props) {
  const { p } = s;
  useEffect(() => {
    if (l.share !== "ota") return;
    const o = operating(p);
    if (!o.valid) {
      delete snapshots["OTA"];
      return;
    }
    const len = o.folded ? p.lp : p.ln;
    // Publish the first stage only. The following stage is a load, not
    // the PMOS mirror of the five-transistor teaching model.
    const data: Params = {
      gm: o.gm1,
      gm2: o.gmP,
      ro: o.roN,
      ro2: o.roP,
      cf: o.cm,
      cl: o.two ? o.c1 : o.cout,
      temp: p.temp,
      id: o.id,
      ov: o.vov,
      w: (o.folded ? p.wlP : p.wlN) * len,
      l: len,
    };
    if (p.mode || !p.linkR) {
      delete data.ro;
      delete data.ro2;
    }
    if (o.folded || o.telescope) {
      delete data.ro;
      delete data.ro2;
      delete data.cf;
    }
    publish("OTA", data);
  }, [p, l.share]);
  const [viewReset, resetView] = useState(0);
  const [hover, light] = useState(""),
    [expanded, expand] = useState<"figure" | "plot" | "">(""),
    [speed, rate] = useState(1);
  const [open, show] = useState(false),
    [running, play] = useState(false),
    [more, reveal] = useState(false),
    [reading, inspect] = useState(false);
  const [compare, dialog] = useState(false),
    [name, rename] = useState(l.title + " · " + (s.copies.length + 1));
  const batch = useRef((s.batch ?? 0) + 1);
  const root = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  useActiveTrack(root, ".st-menu", l.id);
  const { model, error } = useMemo(() => compute(l, p), [l, p]);
  const prev =
    s.compare === "last"
      ? s.past.at(-1)
      : s.compare === "a"
        ? s.a?.p
        : s.compare === "b"
          ? s.b?.p
          : null;
  // Dragging changes the live model every frame, but the reference circuit
  // stays fixed for the entire gesture. Avoid running its solver again.
  const compareTo = prev && !same(prev, p) ? prev : undefined;
  const old = useMemo(
    () => (compareTo ? compute(l, compareTo).model : null),
    [l, compareTo],
  );
  const m = model,
    g = m?.plots.find((t) => t.title === s.plot) ?? m?.plots[0];
  const reference =
    g &&
    old?.plots.find(
      (v) =>
        v.title === g.title &&
        v.unit === g.unit &&
        v.xUnit === g.xUnit &&
        !!v.log === !!g.log &&
        !!v.logY === !!g.logY,
    );
  const baseline = useMemo(() => {
    if (!reference || !g || g.kind === "path") return;
    if (s.compare === "last" && !g.render && !hasCurveChange(g, reference))
      return;
    return reference;
  }, [g, reference, s.compare]);
  const prevLabel = s.compare === "last" ? "修改前" : s.compare?.toUpperCase();
  const views = m?.views ?? [],
    view = views.includes(s.view ?? "") ? s.view! : (views[0] ?? "原理图");
  const focus = hover || s.focus || "";
  const q = g?.title ?? "";
  useActiveTrack(root, ".st-modes", view + " / " + q);
  const cursorKey = (name: string) =>
    m?.plots.some((a) => a.title === name && a.xUnit === "s" && a.play)
      ? "@time"
      : name;
  const value =
    g?.key && Number.isFinite(p[g.key])
      ? p[g.key]
      : g?.pick && !g.play && g.cursor !== undefined
        ? g.cursor
        : s.cursors[cursorKey(q)];
  const index = cursorIndex(g, value);
  const x = g?.x[index] ?? 0;
  const [target, jump] = useState<string | undefined>(
    l.share ? s.focus : undefined,
  );
  function ui(patch: Partial<Session>) {
    update((old) => ({ ...old, ...patch }));
  }
  const select = (id: string) => {
    const c = m?.controls.find((t) => t.key === id);
    ui({ focus: c?.focus ?? id });
    if (id) jump(id);
  };
  const set = (patch: Patch) => {
    play(false);
    const token = batch.current;
    update((old) => {
      const changes = typeof patch === "function" ? patch(old.p) : patch;
      return editSession(old, adjust(l, old.p, changes), token);
    });
  };
  function reset() {
    // Restore the camera and visible curves even when the default tabs are
    // already active. The divider preference belongs to the workspace.
    play(false);
    resetView((x) => x + 1);
    rate(1);
    jump(undefined);
    expand("");
    show(false);
    light("");
    reveal(false);
    inspect(false);
    update((old) => ({
      ...editSession(old, { ...l.initial }, undefined, true),
      focus: "",
      view: undefined,
      plot: undefined,
      cursors: {},
      linked: undefined,
      compare: undefined,
    }));
    scroll.current?.scrollTo({ top: 0 });
  }
  function travel(redo = false) {
    play(false);
    light("");
    update((old) => travelSession(old, redo));
  }
  function seek(v: number, plotName = q) {
    const key = cursorKey(plotName);
    update((state) =>
      state.cursors[key] === v
        ? state
        : { ...state, cursors: { ...state.cursors, [key]: v } },
    );
  }
  function plot(name: string) {
    play(false);
    const plane = m?.plots.some((g) => g.title === name && g.plane);
    ui({
      plot: name,
      ...(views.includes(name) ? { view: plane ? views[0] : name } : {}),
    });
  }
  const ctx: Ctx = {
    p,
    set,
    focus,
    select,
    plot: q,
    index,
    x,
    at: (label) =>
      g
        ? probeValue(
            g,
            g.lines.find((v) => v.label === label),
            index,
          )
        : NaN,
    seek,
    cursor: (name) => s.cursors[cursorKey(name)],
    view,
    send,
  };
  const [dragging, drag] = useState(false);
  // A graph gesture may select a component on every pointer move. On compact
  // screens the parameter panel lives below the graph. Do not scroll the
  // graph out from under the finger while moving a marker.
  const pressOnScene = useRef<{ x: number; y: number; moved: boolean } | null>(
    null,
  );
  useEffect(() => {
    const track = (e: PointerEvent) => {
      const start = pressOnScene.current;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4)
        start.moved = true;
    };
    const stop = () => {
      if (pressOnScene.current?.moved) jump(undefined);
      pressOnScene.current = null;
      drag(false);
    };
    window.addEventListener("pointermove", track);
    window.addEventListener("blur", stop);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", track);
      window.removeEventListener("blur", stop);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, []);
  useLayoutEffect(() => {
    if (!target || dragging || !m) return;
    if (reading) {
      inspect(false);
      return;
    }
    const panel = scroll.current;
    if (!panel) return;
    const control =
      m.controls.find((c) => c.key === target) ??
      m.controls.find((c) => c.focus === target && !c.advanced) ??
      m.controls.find((c) => c.focus === target);
    if (control?.advanced && !more) {
      reveal(true);
      return;
    }
    const field = Array.from(
      panel.querySelectorAll<HTMLElement>("[data-ref]"),
    ).find((t) =>
      control ? t.dataset.param === control.key : t.dataset.ref === target,
    );
    if (field) {
      const box = field.getBoundingClientRect(),
        area = panel.getBoundingClientRect();
      if (box.top < area.top + 4 || box.bottom > area.bottom - 4)
        panel.scrollTop += box.top - area.top - area.height / 2;
      if (
        panel.scrollHeight <= panel.clientHeight &&
        (box.top < 0 || box.bottom > innerHeight)
      )
        field.scrollIntoView({ block: "center", inline: "nearest" });
      if (
        !field.contains(document.activeElement) &&
        !document.activeElement?.closest("[data-param] input[type=text]")
      )
        field
          .querySelector<HTMLElement>(
            "input[type=range]:enabled,select:enabled,[aria-pressed=true]:enabled,[role=switch]:enabled",
          )
          ?.focus({ preventScroll: true });
    }
    jump(undefined);
  }, [target, m, more, dragging, reading]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector(".backdrop,.splash") ||
        (e.target instanceof HTMLInputElement && e.target.type === "text")
      )
        return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["z", "y"].includes(k)) {
        e.preventDefault();
        travel(k === "y" || e.shiftKey);
      }
      if (k === "escape") {
        inspect(false);
        show(false);
        expand("");
        play(false);
        ui({ focus: "" });
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // Animation controls only the sampled time of a deterministic simulation.
  useEffect(() => {
    if (!running || !g?.play || !g.x.length) return;
    const a = g.x[0],
      b = g.x.at(-1)!,
      start = x >= b ? 0 : (x - a) / (b - a || 1);
    let id = 0,
      last = -1,
      origin = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, start + ((now - origin) * speed) / 6400);
      const tick = Math.floor(now / 25);
      if (tick !== last || t >= 1) {
        last = tick;
        seek(a + (b - a) * t);
      }
      if (t >= 1) play(false);
      else id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [running, q, g, speed]);
  function step(dir: number) {
    if (!g) return;
    play(false);
    seek(g.x[eventIndex(g, index, dir)]);
  }
  function store(slot: "a" | "b") {
    ui({
      [slot]: { p: { ...p }, name: l.title + " · " + slot.toUpperCase() },
      compare: slot === "b" && s.a ? "a" : slot,
    });
  }
  function recall(w: Saved) {
    play(false);
    update((old) => ({
      ...editSession(old, { ...w.p }, undefined, true),
      linked: w.name,
    }));
    dialog(false);
  }
  function save() {
    if (!name.trim()) return;
    ui({
      copies: [{ p: { ...p }, name: name.trim() }, ...s.copies].slice(0, 48),
      linked: name.trim(),
    });
    rename(l.title + " · " + (s.copies.length + 2));
  }
  const actions = (list: Action[]) => (
    <Actions actions={list} ctx={ctx} plot={plot} hover={light} />
  );
  let group = "";
  const compareLabel =
    s.compare === "off" || !prev
      ? "对照"
      : s.compare === "last"
        ? "修改前"
        : "对照 " + prevLabel;
  const narrowControls = m?.controls.filter((c) => !c.advanced) ?? [],
    optional = m?.controls.filter((c) => c.advanced) ?? [];
  const bind = (p: Params) => {
    const out = { ...p };
    for (const k of Object.keys(p)) {
      const c = m?.controls.find((c) => c.key === k);
      if (c && c.min !== undefined && c.max !== undefined)
        out[k] = snap(p[k], l.share ? sharedScale(c, s.p[k]) : c);
    }
    set(out);
  };
  const lead =
    m?.lead?.flatMap((key) => narrowControls.filter((c) => c.key === key)) ??
    [];
  const canInspect = !!(m && (m.metrics.length > 4 || m.report));
  const allReadings = reading && canInspect;
  return (
    <main
      ref={root}
      className={"studio " + (expanded ? "st-big-" + expanded : "")}
      data-lesson={l.id}
      data-domain={chapter.domain ?? "digital"}
      aria-label={chapter.title}
      onPointerDownCapture={(e) => {
        batch.current++;
        const target = e.target as Element;
        if (target.closest(".st-svg-wrap,.st-chart svg")) {
          pressOnScene.current = { x: e.clientX, y: e.clientY, moved: false };
          drag(true);
        } else if (target.closest("input[type=range]")) drag(true);
      }}
      onKeyDownCapture={(e) => {
        if (!e.repeat) batch.current++;
      }}
    >
      <aside className="st-aside st-left">
        <div className="st-book">
          <b>{chapter.code}</b>
          <div>
            <strong>{chapter.title}</strong>
            <small>{chapter.subtitle}</small>
          </div>
        </div>
        <div className="st-menu">
          {chapter.lessons.map((entry, j) => {
            const head = group !== entry.group;
            group = entry.group;
            return (
              <div key={entry.id}>
                {head && <h3>{entry.group}</h3>}
                <button
                  type="button"
                  data-lesson-id={entry.id}
                  title={entry.question}
                  aria-current={l.id === entry.id ? "page" : undefined}
                  onKeyDown={(e) => {
                    const dir = ["ArrowDown", "ArrowRight"].includes(e.key)
                      ? 1
                      : ["ArrowUp", "ArrowLeft"].includes(e.key)
                        ? -1
                        : 0;
                    if (!dir) return;
                    e.preventDefault();
                    const n =
                      chapter.lessons[
                        (j + dir + chapter.lessons.length) %
                          chapter.lessons.length
                      ];
                    if (!n) return;
                    choose(n);
                    requestAnimationFrame(() =>
                      document
                        .querySelector<HTMLButtonElement>(
                          '[data-lesson-id="' + n.id + '"]',
                        )
                        ?.focus({ preventScroll: true }),
                    );
                  }}
                  onClick={() => choose(entry)}
                >
                  <small>{String(j + 1).padStart(2, "0")}</small>
                  {entry.title}
                  {l.id === entry.id && <Icon name="right" size={13} />}
                </button>
              </div>
            );
          })}
          {m?.links && m.links.length > 0 && (
            <div className="st-links">
              <h3>关联实验</h3>
              {actions(m.links)}
            </div>
          )}
          {s.copies.length > 0 && (
            <div className="st-copies">
              <h3>设计记录</h3>
              {s.copies.slice(0, 5).map((v, i) => (
                <button
                  key={i}
                  type="button"
                  title={v.name}
                  onClick={() => recall(v)}
                >
                  <Icon name="layers" size={14} />
                  <span>{v.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          className="st-compare"
          onClick={() => dialog(true)}
        >
          <Icon name="panel" size={15} />
          设计对比 <small>A / B</small>
        </button>
      </aside>
      <article className="st-main">
        <header>
          <div className="st-title">
            <h1>{l.title}</h1>
            {s.linked ? (
              <button
                className="st-from"
                onClick={() => dialog(true)}
                title={s.linked}
              >
                {s.linked}
                {l.share && m?.model ? " · " + m.model : ""}
              </button>
            ) : m?.views?.length ? (
              <small>{m.model}</small>
            ) : null}
          </div>
          <div className="st-history">
            {l.share === "ota" && (
              <button
                className="st-joint"
                title="09、10、12 共用当前 OTA、历史及 A/B 快照。打开联调与校核"
                onClick={() =>
                  l.id === "ota-chain"
                    ? dialog(true)
                    : send({ target: "ota-chain", values: {} })
                }
              >
                共用 OTA ↗
              </button>
            )}
            <button
              title="撤销 · Ctrl Z"
              aria-label="撤销"
              disabled={!s.past.length}
              onClick={() => travel()}
            >
              <Icon name="undo" size={15} />
            </button>
            <button
              title="重做 · Ctrl Y"
              aria-label="重做"
              disabled={!s.future.length}
              onClick={() => travel(true)}
            >
              <Icon name="redo" size={15} />
            </button>
            <button
              title={
                l.share
                  ? "复位共用 OTA 为本实验初值，可撤销"
                  : "恢复本实验默认条件，可撤销"
              }
              onClick={reset}
            >
              复位
            </button>
          </div>
        </header>
        <div className="st-quick">
          <FirstMove
            lesson={l}
            model={m}
            pick={(key, name) => {
              if (name && q !== name) plot(name);
              if (expanded === "figure" && name) expand("");
              show(false);
              select(key);
            }}
            hover={light}
          />
          <section>
            <Actions
              actions={m?.actions ?? []}
              primary={m?.prompt?.primary}
              ctx={ctx}
              plot={plot}
              hover={light}
            />
          </section>
        </div>
        {!m ? (
          <div className="st-error">
            <strong>本组参数无法求解</strong>
            <p role="alert">{error}</p>
            <button onClick={() => travel()}>撤销</button>
            <button onClick={reset}>恢复默认</button>
          </div>
        ) : (
          <>
            <ScopeSplit
              scope={l.id}
              kind={
                g?.kind ??
                (g?.plane
                  ? "plane"
                  : g?.lines.length &&
                      g.lines.every((t) => t.offset !== undefined)
                    ? "timing"
                    : "trace")
              }
              expanded={!!expanded}
              lanes={g?.lines.length}
              aspect={(m.width ?? 720) / (m.height ?? 300)}
              plot={q + "/" + view}
            >
              <Figure
                key={view + "-" + viewReset}
                model={m}
                ctx={ctx}
                view={(view) => {
                  play(false);
                  ui({
                    view,
                    ...(m.plots.some((a) => a.title === view && a.plane)
                      ? { plot: m.plots[0].title }
                      : m.plots.some((a) => a.title === view)
                        ? { plot: view }
                        : {}),
                  });
                }}
                hover={light}
                large={expanded === "figure"}
                expand={() => expand(expanded ? "" : "figure")}
              />
              <section className="st-chart">
                <div className="st-tools">
                  <Modes
                    items={m.plots.map((t) => t.title)}
                    graph
                    value={q}
                    change={plot}
                  />
                  <div className="st-icons">
                    {g?.play && (
                      <>
                        <button
                          type="button"
                          onClick={() => step(-1)}
                          aria-label="上一步"
                          title="上一阶段"
                        >
                          <Icon name="previous" size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => play(!running)}
                          aria-pressed={running}
                          aria-label={running ? "暂停" : "播放"}
                          className="st-play"
                          title={running ? "暂停" : "播放"}
                        >
                          <Icon name={running ? "pause" : "play"} size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => step(1)}
                          aria-label="下一步"
                          title="下一阶段"
                        >
                          <Icon name="next" size={15} />
                        </button>
                        <select
                          aria-label="播放速度"
                          value={speed}
                          onChange={(e) => rate(+e.target.value)}
                        >
                          {[0.25, 0.5, 1, 2, 4].map((k) => (
                            <option value={k} key={k}>
                              {k}×
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                    {g?.kind !== "path" &&
                      (s.past.length > 0 || s.a || s.b) && (
                        <select
                          title={compareLabel}
                          aria-label="对照曲线"
                          value={s.compare ?? "auto"}
                          onChange={(e) =>
                            ui({
                              compare: e.target.value as Session["compare"],
                            })
                          }
                        >
                          {s.compare === undefined && (
                            <option value="auto" disabled>
                              对照
                            </option>
                          )}
                          <option value="off">无对照</option>
                          <option value="last" disabled={!s.past.length}>
                            修改前
                          </option>
                          {s.a && (
                            <option value="a">
                              {s.a.preset ? "预设" : "方案"} A
                            </option>
                          )}
                          {s.b && (
                            <option value="b">
                              {s.b.preset ? "预设" : "方案"} B
                            </option>
                          )}
                        </select>
                      )}
                    <button
                      type="button"
                      title={expanded === "plot" ? "恢复布局" : "展开曲线"}
                      onClick={() => expand(expanded ? "" : "plot")}
                    >
                      <Icon
                        name={expanded === "plot" ? "collapse" : "expand"}
                        size={16}
                      />
                    </button>
                  </div>
                </div>
                {g?.x.length ? (
                  g.render ? (
                    g.render(ctx, baseline, prevLabel)
                  ) : (
                    <Plot
                      key={q + "-" + viewReset}
                      graph={g}
                      parameter={m.controls.find((c) => c.key === g.key)?.label}
                      base={baseline}
                      baseName={prevLabel}
                      index={index}
                      focus={focus}
                      set={bind}
                      hover={light}
                      select={(id) => ui({ focus: id })}
                      seek={(t) => {
                        play(false);
                        seek(t);
                      }}
                    />
                  )
                ) : (
                  <div className="st-error">
                    {m.warning ?? "当前模型无可绘制的结果"}
                  </div>
                )}
              </section>
            </ScopeSplit>
            <section className={"st-formula" + (open ? " expanded" : "")}>
              <div>
                <div className="st-expression">
                  <LinkedFormula
                    text={m.formula}
                    terms={makeTerms(m)}
                    ctx={ctx}
                    hover={light}
                  />
                </div>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => show(!open)}
                >
                  {open ? "收起" : "推导与解释"}{" "}
                  <Icon name="chevron" size={14} />
                </button>
              </div>
              {open && (
                <div className="st-steps">
                  <Changes
                    from={old?.metrics}
                    to={m.metrics}
                    name={
                      s.compare === "last"
                        ? "修改前 → 当前"
                        : "方案 " + prevLabel + " → 当前"
                    }
                    neutral={!!(m.warning || old?.warning)}
                    select={(k) => {
                      show(false);
                      select(k);
                    }}
                  />
                  <ol>
                    {m.steps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                  {m.insight && <p>{m.insight}</p>}
                  {m.details?.(ctx)}
                </div>
              )}
            </section>
          </>
        )}
      </article>
      <aside className="st-aside st-right">
        <div className="st-summary">
          <div>
            <h3>工作点读数</h3>
            {canInspect && (
              <button
                type="button"
                aria-expanded={allReadings}
                title={allReadings ? "回到参数 · Esc" : "查看本实验的全部读数"}
                onClick={() => inspect(!allReadings)}
              >
                {allReadings ? "返回参数" : "全部读数"}{" "}
                <Icon name="chevron" size={14} />
              </button>
            )}
          </div>
          <Metrics
            values={m?.metrics.slice(0, 4) ?? []}
            ctx={ctx}
            base={old?.metrics}
          />
        </div>
        {m?.warning && !m.prompt && (
          <div role="alert" className="st-warning">
            {m.warning}
          </div>
        )}
        {allReadings && m && (
          <div className="st-scroll st-all-readings">
            {m.report?.(ctx)}
            {m.metrics.length > 4 && (
              <Metrics
                values={m.metrics.slice(4)}
                ctx={ctx}
                base={old?.metrics}
              />
            )}
            {m.insight && <p className="st-note">{m.insight}</p>}
          </div>
        )}
        <div className="st-scroll" ref={scroll} hidden={allReadings}>
          {lead.length > 0 && (
            <Controls
              list={lead}
              shared={!!l.share}
              ctx={ctx}
              hover={light}
              change={set}
            />
          )}
          {m?.extras?.(ctx)}
          <Controls
            list={narrowControls.filter((c) => !lead.includes(c))}
            shared={!!l.share}
            ctx={ctx}
            hover={light}
            change={set}
          />
          {optional.length > 0 && (
            <>
              <button
                type="button"
                className="st-more"
                aria-expanded={more}
                onClick={() => reveal(!more)}
              >
                <Icon name="chevron" size={13} />
                更多参数 · {optional.length}
              </button>
              {more && (
                <Controls
                  list={optional}
                  shared={!!l.share}
                  ctx={ctx}
                  hover={light}
                  change={set}
                />
              )}
            </>
          )}
          {!allReadings && m?.report?.(ctx)}
          {m && m.metrics.length > 4 && !allReadings && (
            <section className="st-rest">
              <h4>其余读数</h4>
              <Metrics
                values={m.metrics.slice(4)}
                ctx={ctx}
                base={old?.metrics}
              />
            </section>
          )}
          {m?.insight && <p className="st-note">{m.insight}</p>}
        </div>
        <div className="st-save">
          {(["a", "b"] as const).map((key) => (
            <button
              type="button"
              key={key}
              onClick={() => store(key)}
              title={
                s[key]?.preset
                  ? "用当前参数替换预设 " + key.toUpperCase() + "，用于对比"
                  : "保留当前参数用于对比"
              }
            >
              <Icon
                name={s[key] && !s[key].preset ? "check" : "save"}
                size={14}
              />
              {s[key] && !s[key].preset ? "更新" : "保存"} {key.toUpperCase()}
            </button>
          ))}
        </div>
      </aside>
      {compare && (
        <Comparison
          {...{ s, m, l, recall, save, store, name, rename, select, send }}
          close={() => dialog(false)}
        />
      )}
    </main>
  );
}
function Comparison({
  send,
  s,
  m: local,
  l,
  recall,
  save,
  store,
  name,
  rename,
  select,
  close,
}: {
  send: (t: Transfer) => void;
  s: Session;
  m: Model | null;
  l: Lesson;
  recall: (v: Saved) => void;
  save: () => void;
  store: (k: "a" | "b") => void;
  name: string;
  rename: (v: string) => void;
  select: (k: string) => void;
  close: () => void;
}) {
  const [joint, toggleJoint] = useState(false);
  const hasOther = l.share === "ota" && l.id !== "ota-chain";
  const m = useMemo(
    () => (joint ? dashboard(s.p) : local),
    [joint, s.p, local],
  );
  const sets = useMemo(
    () =>
      [s.a, s.b].map((snapshot) =>
        snapshot
          ? joint
            ? dashboard(snapshot.p)
            : compute(l, snapshot.p).model
          : null,
      ),
    [s.a, s.b, l, joint],
  );
  const labels = Array.from(
    new Set([m, ...sets].flatMap((o) => o?.metrics.map((v) => v[0]) ?? [])),
  );
  const cell = (o: Pick<Model, "metrics"> | null, label: string): ReactNode => {
    const v = o?.metrics.find((t) => t[0] === label);
    return v ? <span className={v[4]}>{print(v)}</span> : "—";
  };
  return (
    <Modal title={l.title + " · 设计对比"} close={close}>
      <div className="st-compare-body">
        {hasOther && (
          <div className="st-inline st-joint-tabs">
            <button aria-pressed={!joint} onClick={() => toggleJoint(false)}>
              本实验读数
            </button>
            <button aria-pressed={joint} onClick={() => toggleJoint(true)}>
              整机指标
            </button>
          </div>
        )}
        <Changes
          from={sets[0]?.metrics}
          to={sets[1]?.metrics}
          name="方案 A → B"
          neutral={!!(sets[0]?.warning || sets[1]?.warning)}
        />
        <div className="st-records">
          <table className="st-table">
            <thead>
              <tr>
                <th>读数</th>
                <th>当前</th>
                {(["a", "b"] as const).map((k) => (
                  <th key={k}>
                    <button
                      title={s[k]?.name}
                      disabled={!s[k]}
                      onClick={() => s[k] && recall(s[k]!)}
                    >
                      恢复 {k.toUpperCase()}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((label) => {
                const key = m?.metrics.find((line) => line[0] === label)?.[3];
                return (
                  <tr key={label}>
                    <td>
                      {key ? (
                        <button
                          onClick={() => {
                            close();
                            if (joint)
                              send({
                                target: "ota-chain",
                                values: {},
                                focus: key,
                              });
                            else select(key);
                          }}
                        >
                          {label} ↗
                        </button>
                      ) : (
                        label
                      )}
                    </td>
                    <td>{cell(m, label)}</td>
                    {sets.map((model, i) => (
                      <td key={i}>{cell(model, label)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="st-inline">
          <button onClick={() => store("a")}>将当前保存为 A</button>
          <button onClick={() => store("b")}>将当前保存为 B</button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            value={name}
            aria-label="设计名称"
            onChange={(e) => rename(e.target.value)}
            maxLength={54}
          />
          <button disabled={!name.trim()}>保存到设计记录</button>
        </form>
        <p className="st-note">
          {l.share ? "09、10、12 章共用同一颗 OTA 的设计记录和快照。" : ""}
          实验参数、快照与设计记录保留到本次运行结束。
        </p>
        <div className="st-list">
          {s.copies.map((v, i) => (
            <button key={i} onClick={() => recall(v)}>
              {v.name}
              <small>{v.origin}　恢复 ↗</small>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
