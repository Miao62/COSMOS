import {
  useState,
  useRef,
  type KeyboardEvent,
  useEffect,
  type ReactNode,
} from "react";
import {
  type Control,
  type Metric,
  type Params,
  type Ctx,
  type Action,
} from "../../studio/types";
import {
  display,
  fromSlider,
  toSlider,
  editorFormat,
  parseControl,
  controlText,
  snap,
  sharedScale,
} from "../../studio/state";
import { Icon } from "../Icon";
export const print = (v: Metric) => display(v[1], v[2]);
export function Metrics({
  values,
  ctx,
  base,
}: {
  values: Metric[];
  ctx: Ctx;
  base?: Metric[];
}) {
  return (
    <div className="st-metrics">
      {values.map((m, i) => {
        const [name, , , key, status] = m;
        const ref = base?.find((b) => b[0] === name && b[2] === m[2]);
        const body = (
          <>
            <span>{name}</span>
            <b
              title={print(m)}
              data-long={
                typeof m[1] === "string" && m[1].length > 6 ? "" : undefined
              }
            >
              {print(m)}
            </b>
            {ref && print(ref) !== print(m) && <small>原 {print(ref)}</small>}
          </>
        );
        const cls =
          (status ?? "") + (key && key === ctx.focus ? " is-lit" : "");
        return key ? (
          <button
            key={i}
            type="button"
            className={cls}
            data-read={key}
            onClick={() => ctx.select(key)}
            title={"定位 " + name}
          >
            {body}
          </button>
        ) : (
          <div key={i} className={cls}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
export function Actions({
  actions,
  primary,
  ctx,
  plot,
  hover,
}: {
  actions: Action[];
  primary?: string;
  ctx: Ctx;
  plot: (v: string) => void;
  hover: (k: string) => void;
}) {
  return (
    <>
      {actions.map(
        (
          {
            label,
            set,
            active,
            disabled,
            send,
            title,
            focus,
            plot: next,
            cursor,
          },
          i,
        ) => (
          <button
            key={label + i}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            title={title ?? send?.note ?? label}
            data-send={send?.target}
            data-primary={primary === label || undefined}
            onPointerEnter={() => hover(focus ?? "")}
            onPointerLeave={() => hover("")}
            onClick={() => {
              if (set) ctx.set(set);
              if (next) plot(next);
              if (cursor !== undefined) ctx.seek(cursor, next);
              if (focus) ctx.select(focus);
              if (send) ctx.send(send);
            }}
          >
            {label}
            {send && <Icon name="arrow" size={13} />}
          </button>
        ),
      )}
    </>
  );
}
function Numeric({
  c: standard,
  shared,
  value,
  put,
  focus,
}: {
  c: Control;
  shared: boolean;
  value: number;
  put: (v: number) => void;
  focus: () => void;
}) {
  const [draft, edit] = useState<string | null>(null),
    [error, warn] = useState("");
  const [anchor, pin] = useState<number | null>(null);
  const c = shared ? sharedScale(standard, value, anchor ?? value) : standard;
  const text = editorFormat(value, c);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (draft !== null) {
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    }
  }, [draft !== null]);
  const commit = () => {
    if (draft === null) return;
    const v = parseControl(draft, c, text.unit);
    if (v === null) {
      warn("请输入 " + controlText(c.min, c) + " 至 " + controlText(c.max, c));
      return;
    }
    if (v !== value) put(c.step ? snap(v, c) : v);
    edit(null);
    warn("");
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      edit(text.value);
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
      return;
    e.preventDefault();
    const n =
      (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1) *
      (e.shiftKey ? 10 : 1);
    const v = c.step
      ? value + n * c.step
      : fromSlider(toSlider(value, c) + n / 500, c);
    put(snap(v, c));
  };
  return (
    <>
      <div className="st-ctrl-label">
        <label>{c.label}</label>
        {draft === null ? (
          <button
            type="button"
            className="st-value"
            onClick={() => {
              focus();
              edit(text.value);
              warn("");
            }}
            disabled={c.disabled}
            title="点击精确输入，支持工程单位"
          >
            {controlText(value, c)}
          </button>
        ) : (
          <span className="st-exact">
            <input
              type="text"
              aria-label={c.label + " 精确值"}
              ref={field}
              value={draft}
              onChange={(e) => edit(e.target.value)}
              onFocus={focus}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
                if (e.key === "Escape") {
                  edit(null);
                  warn("");
                }
              }}
            />
            {text.unit}
          </span>
        )}
      </div>
      <input
        aria-label={c.label}
        type="range"
        value={Math.round(toSlider(value, c) * 5000)}
        min={0}
        max={5000}
        step={1}
        aria-valuetext={controlText(value, c)}
        disabled={c.disabled || c.min === c.max}
        style={{ backgroundSize: toSlider(value, c) * 100 + "% 100%" }}
        onKeyDown={key}
        onFocus={() => {
          if (shared) pin(value);
          focus();
        }}
        onPointerDown={() => {
          if (shared) pin(value);
        }}
        onBlur={() => pin(null)}
        onChange={(e) => {
          edit(null);
          warn("");
          put(fromSlider(Number(e.target.value) / 5000, c));
        }}
      />
      {c !== standard && (
        <p className="st-hint" data-shared-range={standard.key}>
          沿用当前设计 · 量程扩至 {controlText(c.min, c)} –{" "}
          {controlText(c.max, c)}
        </p>
      )}
      {error && (
        <p role="alert" className="st-warn">
          {error}
        </p>
      )}
    </>
  );
}
export function Controls({
  list,
  shared = false,
  ctx,
  hover,
  change,
}: {
  list: Control[];
  shared?: boolean;
  ctx: Ctx;
  hover: (k: string) => void;
  change: (p: Params) => void;
}) {
  let group: string | undefined;
  return (
    <>
      {list.map((c, i) => {
        const key = c.key,
          ref = c.focus || key;
        const v = ctx.p[key] ?? c.defaultValue ?? 0,
          put = (x: number) => change({ [key]: x }),
          select = () => ctx.select(key);
        const label = c.group !== group ? c.group : "";
        group = c.group;
        const compact =
          c.choices && c.choices.length <= 4 && c.choices.join("").length <= 19;
        return (
          <div key={key + "-" + i}>
            {label && <h4>{label}</h4>}
            <div
              data-param={key}
              data-ref={ref}
              className={
                "st-ctrl" +
                (ctx.focus === ref ? " st-mark" : "") +
                (c.disabled ? " muted" : "")
              }
              onPointerEnter={() => hover(ref)}
              onPointerLeave={() => hover("")}
            >
              {c.toggle ? (
                <button
                  className="st-toggle"
                  role="switch"
                  aria-checked={!!v}
                  disabled={c.disabled}
                  onClick={() => {
                    select();
                    put(v ? 0 : 1);
                  }}
                >
                  {c.label}
                  <i />
                </button>
              ) : c.choices ? (
                <div className="st-choice">
                  <span>{c.label}</span>
                  {compact ? (
                    <div className="st-seg">
                      {c.choices.map((name, k) => (
                        <button
                          type="button"
                          key={k}
                          aria-pressed={v === k}
                          disabled={c.disabled}
                          onClick={() => {
                            select();
                            put(k);
                          }}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <select
                      aria-label={c.label}
                      value={v}
                      disabled={c.disabled}
                      onFocus={select}
                      onChange={(e) => put(+e.target.value)}
                    >
                      {c.choices.map((name, k) => (
                        <option key={k} value={k}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <Numeric
                  c={c}
                  shared={shared}
                  value={v}
                  put={put}
                  focus={select}
                />
              )}
              {c.hint && <p className="st-hint">{c.hint}</p>}
            </div>
          </div>
        );
      })}
    </>
  );
}
// Keep the teaching model's term IDs intact. Format only a small set of
// established electrical symbols, never an arbitrary English word.
function typeset(text: string) {
  const expression = text.replace(/ {4,}/g, "　　");
  const symbols =
    /(?<![a-zA-Z])([A-Za-z]_[a-zA-Z0-9]+|V(?:DD|DS|GS|TH|BE|OS|REF|CM|BG|IH|IL|in|out|min|max)|t(?:PLH|PHL|setup|hold|pcq|ccq|pd|cd)|C(?:c|L|BL|GD|boot|wire|par|clk|icg)|R(?:z|p|n|PD|pre|on)|I(?:out|PTAT|REF)|gm|Gm)(?![a-zA-Z])/g;
  return expression.split(symbols).map((part, i) =>
    i % 2 ? (
      <span className="st-symbol" key={i}>
        {part[0]}
        <sub>{part.slice(part[1] === "_" ? 2 : 1)}</sub>
      </span>
    ) : (
      part
    ),
  );
}
export function LinkedFormula({
  text,
  terms,
  ctx,
  hover,
}: {
  text: string;
  terms: Record<string, string>;
  ctx: Ctx;
  hover: (k: string) => void;
}) {
  const keys = Object.keys(terms)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const parts: ReactNode[] = [];
  let i = 0,
    prev = 0;
  while (i < text.length) {
    const key = keys.find((k) => text.startsWith(k, i));
    if (!key) {
      i++;
      continue;
    }
    if (prev < i) parts.push(typeset(text.slice(prev, i)));
    const id = terms[key];
    parts.push(
      <button
        type="button"
        data-term={id}
        title={"定位 " + key + " 的关联参数"}
        className={ctx.focus === id ? "st-mark" : ""}
        key={i}
        onPointerEnter={() => hover(id)}
        onPointerLeave={() => hover("")}
        onClick={() => ctx.select(id)}
      >
        {typeset(key)}
      </button>,
    );
    prev = i += key.length;
  }
  parts.push(typeset(text.slice(prev)));
  return <>{parts}</>;
}
