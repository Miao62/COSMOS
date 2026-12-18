import type { Metric } from "../../studio/types";
import { changes } from "../../studio/changes";
export function Changes({
  from,
  to,
  name,
  neutral,
  select,
}: {
  from?: Metric[];
  to?: Metric[];
  name: string;
  neutral?: boolean;
  select?: (key: string) => void;
}) {
  if (!from || !to) return null;
  const rows = changes(from, to, neutral);
  return (
    <div className="st-change">
      <span>{name}</span>
      {rows.length ? (
        rows.map((row) => {
          const body = (
            <>
              <b className={row.kind}>
                {{ gain: "改善", cost: "代价", change: "变化" }[row.kind]}
              </b>
              {row.label}{" "}
              <strong>
                {row.before} → {row.after}
              </strong>
              {row.difference && <small>({row.difference})</small>}
            </>
          );
          return row.focus && select ? (
            <button
              type="button"
              key={row.label}
              onClick={() => select(row.focus!)}
              title={"定位 " + row.label}
            >
              {body}
            </button>
          ) : (
            <div key={row.label}>{body}</div>
          );
        })
      ) : (
        <div>可比读数在当前显示精度内未变</div>
      )}
    </div>
  );
}
