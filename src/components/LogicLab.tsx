import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { parse, format } from "../core/parser";
import { synthesize } from "../core/synthesizer";
import { dual, reconcile } from "../core/spTree";
import { displayExpression, expressionLinks } from "../core/provenance";
import { descendants, type Target } from "../store/editor";
import type { AST, Netlist, Project, Simulation } from "../core/types";
import { presets } from "../core/presets";
interface Props {
  children: ReactNode;
  sim: Simulation;
  choose: (i: number) => void;
  canvasFocus: Target | null;
  p: Project;
  net: Netlist;
  replace: (p: Project) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  toggleLock: () => void;
  highlight: (uids: string[]) => void;
}

function MathNode({
  a,
  hover,
  selected,
  outer = 0,
}: {
  a: AST;
  hover: (a: AST) => void;
  selected: (a: AST) => boolean;
  outer?: number;
}) {
  const rank = { or: 1, xor: 2, and: 3, not: 4, var: 5, const: 5 }[a.kind];
  return (
    <span
      className={"subexpr " + (selected(a) ? "linked" : "")}
      onPointerOver={(e) => {
        e.stopPropagation();
        hover(a);
      }}
    >
      {rank < outer ? "(" : ""}
      {a.kind === "var" ? (
        a.name
      ) : a.kind === "const" ? (
        a.value
      ) : a.kind === "not" ? (
        <span className="overbar">
          <MathNode a={a.arg} selected={selected} hover={hover} />
        </span>
      ) : (
        a.args.map((v, i) => (
          <span key={i}>
            {i > 0 && <em>{{ and: " · ", or: " + ", xor: " ⊕ " }[a.kind]}</em>}
            <MathNode a={v} selected={selected} hover={hover} outer={rank} />
          </span>
        ))
      )}
      {rank < outer ? ")" : ""}
    </span>
  );
}
const chinese = [
  "反相器",
  "与非门",
  "或非门",
  "与门",
  "与或非门",
  "或与非门",
  "异或门",
  "二选一多路器",
  "全加器反相进位",
];
function GateSymbol({ index }: { index: number }) {
  const bubble = index < 3 || index === 4 || index === 5 || index === 8;
  const shape = [
    "M2 12h4M6 5v14l12-7z",
    "M1 8h5m-5 8h5M6 5h5a7 7 0 0 1 0 14H6z",
    "M1 8h6m-6 8h6M5 5q4.8 7 0 14Q15 19 18 12Q15 5 5 5Z",
    "M1 8h5m-5 8h5M6 5h5a7 7 0 0 1 0 14H6z",
    "M1 4h4a3 3 0 0 1 0 6H1zM8 7h3m-9 10h9M10 5q4 7 0 14Q16 19 18 12Q16 5 10 5Z",
    "M1 3q3 3.5 0 7Q6 10 8 6.5Q6 3 1 3zM1 14q3 3.5 0 7Q6 21 8 17.5Q6 14 1 14zM8 6.5h3M8 17.5h3M11 5a7 7 0 0 1 0 14z",
    "M1 8h4m-4 8h4M3 5q5 7 0 14M6 5q5 7 0 14Q15 19 18 12Q15 5 6 5Z",
    "M1 8h5m-5 8h5M6 3v18l12-5V8zM12 19v4",
    "M1 6h5m-5 6h5m-5 6h5M6 4h12v16H6zM9 13h6m-3-3v6",
  ];
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 26 24"
      stroke="currentColor"
      strokeWidth="1.35"
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={shape[index]} />
      {bubble && <circle cx="20" cy="12" r="2" />}
      <path d={bubble ? "M22 12h3" : "M18 12h7"} />
    </svg>
  );
}
function PresetGroup({
  start,
  end,
  heading,
  name,
  choose,
}: {
  start: number;
  end: number;
  heading: string;
  name: string;
  choose: Props["choose"];
}) {
  return (
    <section>
      <h3>{heading}</h3>
      {presets.slice(start, end).map(([title, desc, expr], i) => {
        const index = start + i;
        return (
          <button
            key={title}
            type="button"
            className="al-model"
            data-preset={title}
            title={desc + "  ·  " + expr}
            aria-pressed={name === title}
            onClick={() => choose(index)}
          >
            <GateSymbol index={index} />
            <span>
              {index === 8 ? "Full-Adder" : title}
              <small>{chinese[index]}</small>
            </span>
            {name === title && <Icon name="right" size={12} />}
          </button>
        );
      })}
    </section>
  );
}
export function LogicLab(q: Props) {
  const { p } = q,
    [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(p.expression),
    [error, setError] = useState(""),
    input = useRef<HTMLInputElement>(null),
    cancel = useRef(false);
  useEffect(() => {
    setDraft(p.expression);
    setEditing(false);
    setError("");
  }, [p.expression]);
  function validate(s: string) {
    try {
      const project = {
        ...p,
        name: "Custom",
        expression: s,
        topology: undefined,
        locked: true,
      };
      synthesize(project);
      return "";
    } catch (e) {
      return (e as Error).message;
    }
  }
  function submit() {
    if (cancel.current) {
      cancel.current = false;
      return;
    }
    if (error) return;
    setEditing(false);
    if (draft !== p.expression)
      regenerate({
        ...p,
        name: "Custom",
        expression: draft,
        topology: undefined,
        locked: true,
      });
  }
  function begin() {
    setDraft(p.expression);
    setEditing(true);
    setTimeout(() => {
      input.current?.focus();
      input.current?.select();
    }, 0);
  }
  function regenerate(next: Project) {
    const raw = synthesize(next).topology,
      pdn = reconcile(raw.pdn, q.net.topology.pdn);
    q.replace({ ...next, topology: { ...raw, pdn, pun: dual(pdn) } });
  }
  const ast = useMemo(
    () =>
      displayExpression(
        parse(p.expression),
        q.net.topology.pdn,
        q.net.topology.outputInv,
        p.form === "Factored",
      ),
    [p.expression, p.form, q.net],
  );
  const links = useMemo(
    () => expressionLinks(ast, q.net.topology.pdn, q.net.topology.outputInv),
    [ast, q.net],
  );
  const focus = new Set(
    q.canvasFocus
      ? descendants(q.net.topology[q.canvasFocus.side], q.canvasFocus.uid)
      : [],
  );
  const selected = (n: AST) => {
    const ids = links.get(n) ?? [];
    return !!ids.length && ids.every((s) => focus.has(s));
  };

  const idx = presets.findIndex(([name]) => name === p.name);
  const core = q.net.stages.find((s) => s.role === "core")!;
  const state = q.sim.nodes[core.output];
  const up = state === 1 || state === "X",
    down = state === 0 || state === "X";
  return (
    <>
      <aside className="al-side logic-library" aria-label="逻辑门与综合设置">
        <PresetGroup
          start={0}
          end={4}
          heading="Basic Gates"
          choose={q.choose}
          name={p.name}
        />
        <PresetGroup
          start={4}
          end={presets.length}
          heading="Composite"
          choose={q.choose}
          name={p.name}
        />
        <section className="logic-settings">
          {" "}
          {(
            [
              ["Synthesis · 综合", ["Auto-INV", "Dual-Rail"], p.mode, "mode"],
              ["Optimization · 优化", ["Literal", "Factored"], p.form, "form"],
            ] as const
          ).map(([label, opts, current, field]) => (
            <div className="cmd-group" key={label}>
              <div className="eyebrow">{label}</div>
              <div className="seg">
                {opts.map((o) => (
                  <button
                    disabled={!p.locked}
                    key={o}
                    aria-pressed={o === current}
                    className={o === current ? "active" : ""}
                    onClick={() => {
                      if (current !== o)
                        regenerate({ ...p, [field]: o, topology: undefined });
                    }}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </aside>
      <div className="logic-center">
        <section className="logic-stage">
          <header>
            <div>
              <div className="eyebrow">
                {idx < 0
                  ? "Custom logic"
                  : idx < 4
                    ? "Basic gate"
                    : "Composite gate"}
              </div>
              <div className="gate-title">
                <h1>{p.name}</h1>
                <span>{idx < 0 ? "自定义拓扑" : chinese[idx]}</span>
              </div>
            </div>
            <div className="logic-actions">
              <button
                className="icon-btn history-action"
                title="Undo"
                aria-label="Undo"
                disabled={!q.canUndo}
                onClick={q.undo}
              >
                <Icon name="undo" />
              </button>
              <button
                className="icon-btn history-action"
                title="Redo"
                aria-label="Redo"
                disabled={!q.canRedo}
                onClick={q.redo}
              >
                <Icon name="redo" />
              </button>
              <button
                className={"lock-btn " + (p.locked ? "locked" : "unlocked")}
                title={
                  p.locked
                    ? "解除对偶锁定，可分别编辑上下拉网络"
                    : "根据下拉网络重建对偶上拉网络"
                }
                aria-pressed={p.locked}
                onClick={q.toggleLock}
              >
                <Icon name={p.locked ? "lock" : "unlock"} size={13} />
                {p.locked ? "Dual Lock" : "Decoupled"}
              </button>
            </div>
          </header>
          <div className={"formula " + (error ? "invalid" : "")}>
            <span className="assignment">
              {p.locked ? (
                "Y"
              ) : (
                <>
                  Y<sub>ref</sub>
                </>
              )}{" "}
              =
            </span>{" "}
            {editing ? (
              <input
                aria-label="Boolean expression"
                ref={input}
                spellCheck={false}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setError(validate(e.target.value));
                }}
                onBlur={submit}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !error) input.current?.blur();
                  if (e.key === "Escape") {
                    cancel.current = true;
                    setError("");
                    setDraft(p.expression);
                    setEditing(false);
                  }
                }}
              />
            ) : (
              <button
                className="math"
                aria-label={"编辑布尔表达式 Y = " + format(ast)}
                title={"Edit Y = " + format(ast)}
                onClick={() => {
                  cancel.current = false;
                  begin();
                }}
                onPointerLeave={() => q.highlight([])}
              >
                <MathNode
                  a={ast}
                  selected={selected}
                  hover={(a) => q.highlight(links.get(a) ?? [])}
                />
                <Icon name="edit" size={12} />
              </button>
            )}
            {!editing && p.locked && (
              <span className="logic-result" data-level={q.sim.output}>
                = <b>{q.sim.output}</b>
              </span>
            )}
            {error && (
              <div className="error-tip" role="alert">
                {error}
              </div>
            )}
          </div>

          <div className="logic-paths">
            {p.locked ? (
              <>
                <span data-on={up}>PUN 上拉 · {up ? "导通" : "断开"}</span>
                <i />
                <span data-on={down}>PDN 下拉 · {down ? "导通" : "断开"}</span>
                {q.net.outputInv > 0 && (
                  <>
                    <i />
                    <span>输出反相</span>
                  </>
                )}
              </>
            ) : (
              <span className="warning">
                双网独立编辑 · 公式仅参考 PDN，Y 由实际通路决定
              </span>
            )}
          </div>
        </section>
        {q.children}
      </div>
    </>
  );
}
