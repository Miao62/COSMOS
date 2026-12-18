import type { Inputs } from "../../core/types";
import { Icon } from "../Icon";
export function InputDock({
  vars,
  bits,
  change,
}: {
  vars: string[];
  bits: Inputs;
  change: (v: Inputs) => void;
}) {
  return (
    <section className="input-dock">
      <h3>
        <Icon name="switch" /> Inputs <small>输入向量</small>
      </h3>
      <div className="input-rows">
        {!vars.length && "常量输入"}
        {vars.map((v) => (
          <div className="bit-row" key={v}>
            <b>{v}</b>
            <button
              role="switch"
              aria-checked={!!bits[v]}
              aria-label={"Toggle " + v}
              onClick={() => change({ ...bits, [v]: bits[v] ? 0 : 1 })}
            >
              <span className={!bits[v] ? "chosen" : ""}>0</span>
              <span className={bits[v] ? "chosen high" : ""}>1</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
