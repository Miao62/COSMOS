import { publish } from "../../spectral/bridge";
import {
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from "react";
import { Icon } from "../Icon";
import { useControls, ExactEntry } from "./controls";
import { Inspector } from "./Inspector";
import { Formula } from "./Formula";
import { Physical, SymbolView } from "./Graphic";
import {
  changePolarity,
  constrained,
  demoFrame,
  device,
  limits,
  physics,
  setValue,
  toggleLock,
  type Demo,
  type Device,
  type Numeric,
  type Polarity,
  type Variable,
} from "../../device/physics";
import {
  demoNames,
  engineering,
  units,
  type Metric,
} from "../../device/notation";
import "../../styles/device-lab.css";
type Pair = [Device, Device];
type LabState = { pair: Pair; split: boolean; active: 0 | 1; symbol: boolean };
const initial = (): LabState => ({
  pair: [device(), device("PMOS")],
  split: false,
  active: 0,
  symbol: false,
});
function updated(s: LabState, i: 0 | 1, p: Device) {
  const pair: Pair = [...s.pair];
  pair[i] = p;
  return { ...s, pair };
}
function FetIcon({ p }: { p: Polarity }) {
  return (
    <svg
      width="20"
      height="22"
      viewBox="0 0 22 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      aria-hidden="true"
    >
      <path d="M16 2v4h-5v12h5v4M8 6v12" />
      {p === "PMOS" ? (
        <>
          <circle cx="5.7" cy="12" r="2.2" />
          <path d="M1 12h2.5" />
        </>
      ) : (
        <path d="M1 12h7" />
      )}
    </svg>
  );
}
type PaneProps = {
  p: Device;
  i: 0 | 1;
  split: boolean;
  active: boolean;
  symbol: boolean;
  activate: () => void;
  interrupt: () => void;
  change: (k: Variable, v: number) => void;
  view: ReactNode;
  polarity: (s: Polarity) => void;
};
function Pane({
  p,
  i,
  split,
  active,
  symbol,
  activate,
  interrupt,
  change,
  view,
  polarity,
}: PaneProps) {
  const c = useControls(p, change, activate, interrupt),
    [expanded, setExpanded] = useState<Metric | null>(null),
    [probe, setProbe] = useState<{ m: Metric; serial: number } | null>(null);
  useEffect(() => {
    if (!probe) return;
    const t = setTimeout(() => setProbe(null), 1250);
    return () => clearTimeout(t);
  }, [probe]);
  function pulse(m: Metric) {
    activate();
    setProbe({ m, serial: performance.now() });
  }
  const kd = probe?.m === "ro" ? "drain" : "gate",
    delta = probe?.m === "gain" ? 0.001 : 0.01;
  const response = physics({ ...p, [kd]: p[kd] + delta }).id - c.o.id;
  return (
    <section
      className={"dl-pane " + (active ? "active" : "")}
      data-device={i ? "B" : "A"}
      data-region={c.o.region}
      data-id={c.o.id}
      data-gm={c.o.gm}
      data-ro={c.o.ro}
      data-gain={c.o.gain}
      data-width={p.width}
      data-vov={c.o.overdrive}
      data-locked={p.target !== null}
      onPointerDownCapture={activate}
      onFocusCapture={activate}
    >
      <Formula
        c={c}
        expanded={expanded}
        title={
          <div className="dl-device-id">
            {split ? (
              <button
                className="dl-select"
                aria-pressed={active}
                onClick={activate}
              >
                器件 {i ? "B" : "A"}
                {p.target !== null && <Icon name="lock" size={11} />}
              </button>
            ) : (
              <h3>Device Lab</h3>
            )}
            <h1>
              {split ? (
                <button
                  aria-label="切换极性"
                  title="切换 NMOS / PMOS"
                  onClick={() =>
                    polarity(p.polarity === "NMOS" ? "PMOS" : "NMOS")
                  }
                >
                  {p.polarity}
                  <Icon name="chevron" size={12} />
                </button>
              ) : (
                <>
                  {p.polarity}
                  <small>
                    {p.polarity === "NMOS" ? "n 沟道" : "p 沟道"} MOSFET
                  </small>
                </>
              )}
            </h1>
            {split && (
              <small className="dl-flags">
                {p.clm ? "λ" : ""} {p.bodyEffect ? "γ" : ""} ·{" "}
                {p.temperature.toFixed(0)} K
              </small>
            )}
          </div>
        }
      />
      <Inspector
        c={c}
        split={split}
        expanded={expanded}
        inspect={(m) => {
          setExpanded(m === expanded ? null : m);
          if (m !== expanded) pulse(m);
        }}
      />
      <div className="dl-figure">
        {!split && (
          <header>
            <h3>
              <Icon name={symbol ? "mos" : "layers"} size={15} />
              {symbol ? "Small Signal" : "Cross Section"}
            </h3>
            {view}
          </header>
        )}
        <div
          className={"dl-drawing " + (split ? "compact" : "")}
          key={symbol ? "symbol" : "physical"}
        >
          <div className="dl-illustration">
            {symbol ? (
              <SymbolView c={c} />
            ) : (
              <Physical c={c} probe={probe?.serial ?? null} />
            )}
            {probe && (
              <div
                key={probe.serial}
                className={"dl-probe " + kd}
                data-probe={probe.m}
              >
                <span>
                  {kd === "gate"
                    ? "Δ" + (p.polarity === "NMOS" ? "VGS" : "VSG")
                    : "Δ" + (p.polarity === "NMOS" ? "VDS" : "VSD")}{" "}
                  +{delta * 1000} mV
                </span>
                <b>
                  {probe.m === "gain"
                    ? c.o.gain !== null && Number.isFinite(c.o.gain)
                      ? "δVᴅ（开路） " +
                        engineering(-c.o.sign * c.o.gain * delta, "V")
                      : "gᴅꜱ = 0 · 无有限开路增益"
                    : "ΔIᴅ " + engineering(response, "A")}
                </b>
              </div>
            )}
          </div>
        </div>
        {!split && (
          <div className="dl-caption">
            <span>
              {symbol
                ? "小信号线性化 · 电流以流入漏极为正"
                : "长沟道模型 · 定性剖面示意"}
            </span>
            <span>
              {symbol ? "悬停查看端口与变量" : "拖动手柄调整偏置与尺寸"}
            </span>
          </div>
        )}
      </div>
      {c.entry && <ExactEntry key={c.entry.key + c.entry.x} c={c} />}
    </section>
  );
}
function Settings({
  p,
  change,
  close,
}: {
  p: Device;
  change: (k: Variable, v: number) => void;
  close: () => void;
}) {
  const rows: [Numeric, string][] = [
    ["mobility", "μCox · 300 K"],
    ["vth0", "|VTH0| · 300 K"],
    ["lambda", "λ"],
    ["gamma", "γ"],
    ["temperature", "T"],
  ];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const click = (e: PointerEvent) => {
      if (
        !ref.current?.contains(e.target as Node) &&
        !(e.target as Element).closest("[data-settings]")
      ) {
        const focused = document.activeElement;
        if (
          focused instanceof HTMLInputElement &&
          ref.current?.contains(focused)
        )
          focused.blur();
        close();
      }
    };
    window.addEventListener("keydown", exit);
    window.addEventListener("pointerdown", click);
    return () => {
      window.removeEventListener("keydown", exit);
      window.removeEventListener("pointerdown", click);
    };
  }, [close]);
  return (
    <div className="dl-settings" ref={ref} role="dialog" aria-label="工艺常量">
      <header>
        <b>工艺常量</b>
        <button onClick={close} aria-label="关闭工艺设置">
          <Icon name="close" size={14} />
        </button>
      </header>
      {rows.map(([k, label]) => (
        <label key={k}>
          {label}
          <input
            key={p[k]}
            aria-label={k}
            type="number"
            min={limits[k][0]}
            max={limits[k][1]}
            step="any"
            defaultValue={p[k]}
            onBlur={(e) => {
              if (e.target.value.trim()) change(k, Number(e.target.value));
              e.target.value = String(p[k]);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          <small>{units[k]}</small>
        </label>
      ))}
      <p>
        V<sub>TH</sub> = V<sub>TH0</sub>(T)
        {p.bodyEffect && (
          <>
            {" "}
            + γ (√(2φ<sub>F</sub> + V
            <sub>{p.polarity === "NMOS" ? "SB" : "BS"}</sub>) − √2φ<sub>F</sub>)
          </>
        )}
        <br />
        2φ<sub>F</sub> = 0.70 V
      </p>
    </div>
  );
}
const MIME = "application/x-cosmos-device";
export function DeviceLab({
  digital,
  visible,
  handoff,
}: {
  visible: boolean;
  digital?: () => void;
  handoff?: { seq: number; patch: Partial<Device> } | null;
}) {
  const [s, setS] = useState<LabState>(initial),
    [settings, setSettings] = useState(false),
    [running, setRunning] = useState<Demo | null>(null),
    [drop, setDrop] = useState<"left" | "right" | null>(null),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!handoff) return;
    setS((old) => ({
      ...old,
      active: 0,
      pair: [{ ...old.pair[0], target: null, ...handoff.patch }, old.pair[1]],
    }));
    setMessage("已从 Differential Lab 导入器件工作点");
  }, [handoff]);
  const frame = useRef(0),
    sRef = useRef(s);
  sRef.current = s;
  const [epoch, setEpoch] = useState(0);
  const active = s.pair[s.active],
    stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = physics(active);
    publish("Device", {
      gm: v.gm,
      gmb: v.gmb,
      ro: v.ro,
      id: v.current,
      ov: v.overdrive,
      w: active.width * 1e-6,
      l: active.length * 1e-6,
      temp: active.temperature,
    });
  }, [active]);
  function stop() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setRunning(null);
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useEffect(() => {
    if (!visible) {
      stop();
      setSettings(false);
      setDrop(null);
    }
  }, [visible]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2300);
    return () => clearTimeout(timer);
  }, [message]);
  function activate(i: 0 | 1) {
    setS((v) => (v.active === i ? v : { ...v, active: i }));
  }
  function alter(i: 0 | 1, fn: (p: Device) => Device) {
    stop();
    const before = sRef.current.pair[i],
      after = fn(before);
    if (after === before && before.target !== null)
      setMessage("锁流约束 · 当前调整超出可实现范围");
    setS((v) => updated(v, i, fn(v.pair[i])));
  }
  function value(i: 0 | 1, k: Variable, v: number) {
    alter(i, (p) => setValue(p, k, v));
  }
  function place(kind: Polarity, side: 0 | 1) {
    stop();
    setDrop(null);
    setS((v) => ({
      ...updated(v, side, device(kind)),
      split: side === 1 || v.split,
      active: side,
    }));
  }
  function sideOf(e: ReactDragEvent) {
    const b = stage.current!.getBoundingClientRect();
    if (sRef.current.split) {
      const pane = (e.target as Element).closest("[data-device]");
      if (pane) return pane.getAttribute("data-device") === "B" ? 1 : 0;
    }
    return e.clientX - b.left > b.width * 0.5 ? 1 : 0;
  }
  function start(d: Demo) {
    stop();
    setSettings(false);
    setMessage("");
    const snap = sRef.current,
      origin = snap.pair[snap.active],
      compare = d === "efficiency" && !snap.split,
      i: 0 | 1 = compare ? 1 : snap.active;
    let base = compare
      ? updated({ ...snap, active: i, split: true }, 0, {
          ...demoFrame(origin, d, 0),
          target: null,
        })
      : snap;
    base = updated(base, i, demoFrame(origin, d, 0));
    setS(base);
    setRunning(d);
    const startTime = performance.now(),
      duration = 2100;
    function tick(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      setS((v) => updated(v, i, demoFrame(origin, d, t)));
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else {
        setRunning(null);
        frame.current = 0;
      }
    }
    frame.current = requestAnimationFrame(tick);
  }
  function lock() {
    stop();
    const next = toggleLock(active);
    if (next === active) {
      setMessage("请先建立非零漏极电流，再锁定 ID");
      return;
    }
    setS((v) => updated(v, v.active, next));
  }
  const visibleIndices: (0 | 1)[] = s.split ? [0, 1] : [0];

  const view = (
    <div className="al-tabs dl-view-switch">
      {["剖面", "符号"].map((v, j) => (
        <button
          key={v}
          aria-pressed={s.symbol === !!j}
          onClick={() => setS((a) => ({ ...a, symbol: !!j }))}
        >
          {v}
        </button>
      ))}
    </div>
  );
  return (
    <main
      className={"device-lab" + (s.split ? " comparing" : "")}
      aria-label="Device Lab 工作台"
    >
      <aside className="al-side dl-library" aria-label="器件和实验">
        {s.split && (
          <section className="dl-active">
            <h3>
              Editing <small>当前器件</small>
            </h3>
            <div className="al-tabs">
              {([0, 1] as const).map((i) => (
                <button
                  key={i}
                  aria-pressed={i === s.active}
                  onClick={() => {
                    stop();
                    activate(i);
                  }}
                >
                  {i ? "B" : "A"} · {s.pair[i].polarity}
                </button>
              ))}
            </div>
          </section>
        )}
        <section className="dl-palette">
          <h3>
            Devices{" "}
            {digital ? (
              <button type="button" className="dl-digital" onClick={digital}>
                数字开关 ↗
              </button>
            ) : (
              <small>器件</small>
            )}
          </h3>
          {(["NMOS", "PMOS"] as Polarity[]).map((kind) => (
            <button
              key={kind}
              className="al-model"
              aria-pressed={active.polarity === kind}
              aria-label={kind}
              draggable
              data-palette={kind}
              title={"拖入 " + kind + "，放到右侧可并排对照"}
              onDragStart={(e) => {
                stop();
                e.dataTransfer.effectAllowed = "copy";
                e.dataTransfer.setData(MIME, kind);
              }}
              onDragEnd={() => setDrop(null)}
              onClick={() => {
                if (kind !== active.polarity)
                  alter(s.active, (p) => changePolarity(p, kind));
              }}
            >
              <FetIcon p={kind} />
              <span>
                {kind}
                <small>{kind === "NMOS" ? "n 沟道" : "p 沟道"}</small>
              </span>
              {active.polarity === kind && <Icon name="right" size={12} />}
            </button>
          ))}
        </section>
        <section className="al-patches">
          <h3>
            Patches <small>模型修正</small>
          </h3>
          {(
            [
              ["clm", "λ", "沟道调制"],
              ["bodyEffect", "γ", "体效应"],
            ] as const
          ).map(([key, symbol, label]) => (
            <button
              key={key}
              role="switch"
              aria-label={symbol + " " + label}
              aria-checked={active[key]}
              onClick={() =>
                alter(s.active, (p) => constrained(p, { [key]: !p[key] }))
              }
            >
              <code>{symbol}</code>
              {label}
              <i />
            </button>
          ))}
          <button
            className="dl-process"
            data-settings
            title="工艺常量"
            aria-label="工艺常量"
            aria-expanded={settings}
            onClick={() => {
              stop();
              setSettings(!settings);
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
            >
              <path d="m9 3 .7-1h4.6l.7 2 2 .9 2.2-.4 2 3.5-1.5 1.6.3 2.4 1.2 1.7-2 3.5-2.2-.4-2 1.1-.7 2.1H9.7l-.7-2.1-2-1.1-2.2.4-2-3.5 1.4-1.7v-2.3L2.8 8.1l2-3.4L7 5l2-1z" />
              <circle cx="12" cy="11.5" r="3.2" />
            </svg>
            工艺常量{" "}
            <code className="dl-model">{active.temperature.toFixed(0)} K</code>
          </button>
        </section>
        <section className="dl-experiments">
          <h3>
            Experiments <small>演示</small>
          </h3>
          <div className="dl-demos">
            {(Object.keys(demoNames) as Demo[]).map((d) => (
              <button
                key={d}
                data-demo={d}
                aria-pressed={running === d}
                className={running === d ? "playing" : ""}
                onClick={() => (running === d ? stop() : start(d))}
              >
                <span className="dl-play" />
                {demoNames[d]}
              </button>
            ))}
          </div>
        </section>
        <button
          className="dl-reset"
          title="重置实验"
          aria-label="重置实验"
          onClick={() => {
            stop();
            setSettings(false);
            setMessage("");
            setEpoch((v) => v + 1);
            setS(initial());
          }}
        >
          <Icon name="undo" size={14} />
          重置实验
        </button>
      </aside>
      <div
        className={"dl-stage " + (s.split ? "split" : "")}
        ref={stage}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes(MIME)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDrop(sideOf(e) ? "right" : "left");
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setDrop(null);
        }}
        onDrop={(e) => {
          const kind = e.dataTransfer.getData(MIME);
          if (kind === "NMOS" || kind === "PMOS") {
            e.preventDefault();
            place(kind, sideOf(e));
          }
        }}
      >
        {visibleIndices.map((i) => (
          <Pane
            key={epoch + "-" + i}
            i={i}
            p={s.pair[i]}
            split={s.split}
            active={i === s.active}
            symbol={s.symbol}
            activate={() => activate(i)}
            interrupt={stop}
            change={(k, v) => value(i, k, v)}
            view={view}
            polarity={(kind) => alter(i, (p) => changePolarity(p, kind))}
          />
        ))}
        {drop && (
          <div className={"dl-drop " + drop}>
            {drop === "right" ? "放置器件 B · 并排对照" : "放置器件 A"}
          </div>
        )}
      </div>

      <footer className="dl-footer">
        <button
          className="dl-tool"
          onClick={lock}
          aria-pressed={active.target !== null}
        >
          <Icon name={active.target === null ? "unlock" : "lock"} size={14} />
          锁定 Iᴅ
        </button>

        {s.split && view}
        <span
          className="dl-hint"
          role="status"
          data-alert={!!message || undefined}
        >
          {message ||
            (running
              ? demoNames[running] + " · 拖动即可接管"
              : s.split
                ? "正在编辑器件 " + (s.active ? "B" : "A")
                : "点击读数查看推导与微扰")}
        </span>
        <button
          className="dl-tool"
          aria-pressed={s.split}
          onClick={() => {
            stop();
            setS((v) => ({ ...v, split: !v.split, active: 0 }));
          }}
        >
          <Icon name="panel" />
          并排对照
        </button>
      </footer>
      {settings && (
        <Settings
          key={s.active}
          p={active}
          change={(k, v) => value(s.active, k, v)}
          close={() => setSettings(false)}
        />
      )}
    </main>
  );
}
