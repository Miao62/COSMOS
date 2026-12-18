import { Icon } from "../Icon";
import { Param, type Controls } from "./controls";
import {
  digits,
  labels,
  metricText,
  units,
  type Metric,
} from "../../device/notation";
import { range, readValue, type Variable } from "../../device/physics";

const metricLabels = {
  id: (
    <i>
      I<sub>D</sub>
    </i>
  ),
  gm: (
    <i>
      g<sub>m</sub>
    </i>
  ),
  ro: (
    <i>
      r<sub>o</sub>
    </i>
  ),
  gain: (
    <i>
      g<sub>m</sub>r<sub>o</sub>
    </i>
  ),
};
const metricNames = {
  id: "漏极电流",
  gm: "跨导",
  ro: "输出电阻",
  gain: "本征增益",
};
function Dial({ c, k, split }: { c: Controls; k: Variable; split: boolean }) {
  const label = labels(c.p)[k],
    value = readValue(c.p, k),
    [min, max] = range(c.p, k);
  const locked = k === "width" && c.p.target !== null;
  const tint = k === "lambda" || k === "body" ? "#cf9e70" : "#7eabd9";
  const progress = ((value - min) / (max - min)) * 100;
  if (split) return <Param c={c} k={k} />;
  const voltage = label.match(/V([A-Z]+)/);
  return (
    <div className="dl-dial" data-key={k} data-lit={c.focus === k || undefined}>
      <span className="dl-variable">
        {voltage ? (
          <i>
            {label.startsWith("|") && "|"}V<sub>{voltage[1]}</sub>
            {label.endsWith("|") && "|"}
          </i>
        ) : (
          <i>{label}</i>
        )}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step="any"
        value={value}
        disabled={locked}
        aria-label={label + " 滑杆"}
        aria-valuetext={value.toFixed(digits(k)) + " " + units[k]}
        style={{
          color: tint,
          backgroundImage:
            "linear-gradient(to right," +
            tint +
            " " +
            progress +
            "%,#283544 " +
            progress +
            "%)",
        }}
        onPointerDown={c.interrupt}
        onPointerEnter={() => c.setFocus(k)}
        onPointerLeave={() => c.setFocus(null)}
        onFocus={() => c.setFocus(k)}
        onBlur={() => c.setFocus(null)}
        onKeyDown={c.bind(k).onKeyDown}
        onChange={(e) => c.change(k, e.currentTarget.valueAsNumber)}
      />
      <Param c={c} k={k}>
        {locked && <Icon name="lock" size={11} />}
        {value.toFixed(digits(k))} <small>{units[k]}</small>
      </Param>
    </div>
  );
}

export function Inspector({
  c,
  split,
  expanded,
  inspect,
}: {
  c: Controls;
  split: boolean;
  expanded: Metric | null;
  inspect: (m: Metric) => void;
}) {
  const keys: Variable[] = ["gate", "drain", "width", "length", "threshold"];
  if (c.p.clm) keys.push("lambda");
  if (c.p.bodyEffect) keys.push("body");
  return (
    <aside className="dl-inspector" aria-label="器件读数与参数">
      {!split && (
        <h3>
          <Icon name="pulse" size={15} />
          Readouts <small>工作点</small>
        </h3>
      )}
      <div className="dl-metrics">
        {(Object.keys(metricNames) as Metric[]).map((m) => {
          const text = metricText(m, c.o).trim();
          const [number, unit] = text.split(" ");
          return (
            <button
              key={m}
              data-metric={m}
              aria-expanded={expanded === m}
              title={metricNames[m] + " · 点击查看推导与微扰"}
              onClick={() => inspect(m)}
            >
              <span>
                {metricLabels[m]}
                {!split && <small>{metricNames[m]}</small>}
              </span>
              <strong>
                {number}
                {unit && (
                  <>
                    {" "}
                    <small>{unit}</small>
                  </>
                )}
              </strong>
            </button>
          );
        })}
      </div>
      {!split && (
        <h3>
          <Icon name="switch" size={15} />
          Parameters <small>器件参数</small>
        </h3>
      )}
      <div className="dl-values" aria-label="公式变量">
        {keys.map((k) => (
          <Dial key={k} c={c} k={k} split={split} />
        ))}
      </div>
      {!split && (
        <p className="dl-guide">
          {c.p.target !== null
            ? "锁流时自动调节 W"
            : "拖动公式变量 · 双击数值精确输入"}
        </p>
      )}
    </aside>
  );
}
