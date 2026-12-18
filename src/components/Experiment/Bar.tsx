import type { ReactNode } from "react";
import { Icon } from "../Icon";
import "../../styles/experiment.css";
export type Action = [
  name: string,
  apply: () => void,
  selected?: boolean,
  disabled?: boolean,
];
export type Start = { key: string; plot?: string; run: () => void };
function Hint({ hint, start }: { hint: string; start?: Start }) {
  const match = /^(.*?)\[([^\]]+)\](.*)$/.exec(hint);
  if (!match || !start) return <span>{hint.replace(/[\[\]]/g, "")}</span>;
  const [, first, label, last] = match;
  const title = "定位" + label + (start.plot ? " · 查看" + start.plot : "");
  return (
    <button
      type="button"
      className="experiment-start"
      data-start={start.key}
      data-destination={start.plot}
      title={title}
      aria-label={title}
      onClick={start.run}
    >
      {first}
      <strong>{label}</strong>
      {last}
    </button>
  );
}

export function Bar({
  hint,
  start,
  reading,
  actions,
}: {
  hint: string;
  start?: Start;
  reading?: ReactNode;
  actions: Action[];
}) {
  return (
    <section className="experiment-bar" aria-label="实验操作">
      <div className="experiment-note">
        <Icon name="pulse" size={15} />
        <Hint hint={hint} start={start} />
        {reading && <output>{reading}</output>}
      </div>
      <div className="experiment-actions">
        {actions.map(([name, run, pressed, disabled]) => (
          <button
            type="button"
            key={name}
            aria-pressed={pressed}
            disabled={disabled}
            onClick={run}
          >
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}
