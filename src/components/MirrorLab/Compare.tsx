import { useMemo, useState } from "react";
import { Modal } from "../Modal";
import { fmt } from "../../amplifier/units";
import { presets, measures, type Alternative } from "../../mirror/compare";
import { experiments, solveMirror } from "../../mirror/model";
import { selected, snapshot, type Snapshot } from "./session";
import { apps, generators } from "./Controls";

function column(s: Snapshot, kind?: Alternative) {
  const d = selected(s.d, s.branch);
  const base = measures(d, kind);
  const ota = d.id === "ota";
  const m = solveMirror(d);
  const values = new Map(base.rows.map(([name, value]) => [name, value]));
  // The solver already removes roundoff at equal currents. Keep the display
  // threshold identical to the workbench, including the multi-output case.
  if (!ota && kind !== "fixed") values.set("复制误差", fmt(100 * m.o.eps, "%"));
  const circuit =
    d.circuit === "cascode"
      ? d.bias === "manual"
        ? "只调输出侧"
        : "传统自偏"
      : d.circuit === "wide"
        ? generators[d.bias]
        : "普通镜";
  return { d, m, ota, values, status: base.status, circuit };
}
export function Compare({
  d,
  saved,
  apply,
  close,
}: {
  d: Snapshot;
  saved: (Snapshot | null)[];
  apply: (n: Snapshot) => void;
  close: () => void;
}) {
  const items = useMemo(() => presets(), []);
  const [i, pick] = useState(saved.some(Boolean) ? -1 : 0);
  const item = items[i];
  const l = item ? snapshot(item[1]) : (saved[0] ?? d);
  const r = item ? snapshot(item[2]) : (saved[1] ?? d);
  const kind = item?.[4];
  const note =
    item?.[3] ??
    (saved.every(Boolean)
      ? "高亮行表示两份方案有差异。加载后可撤销。"
      : "未保存的位置显示当前设计。");
  const left = column(l, kind),
    right = column(r);
  const entries: [string, string, string][] = [];
  const row = (label: string, show: (c: ReturnType<typeof column>) => string) =>
    entries.push([label, show(left), show(right)]);
  row("电源 VDD", ({ d }) => fmt(d.vdd, "V"));
  row(
    left.ota && right.ota
      ? "尾电流"
      : left.ota || right.ota
        ? "参考 / 尾电流"
        : "参考电流",
    ({ d, ota }) => fmt(ota ? d.iss : d.ref, "A"),
  );
  row("输出设定", ({ d, ota }) =>
    ota && !d.clamped ? "空载" : fmt(d.out, "V"),
  );
  if (left.ota || right.ota) {
    row("共模输入 VCM", ({ d, ota }) => (ota ? fmt(d.vcm, "V") : "—"));
    row("差模输入 Vid", ({ d, ota }) => (ota ? fmt(d.vid, "V") : "—"));
    row("尾阻 RSS", ({ d, ota }) =>
      ota ? fmt(d.finite ? d.rss : Infinity, "Ω") : "—",
    );
  }
  if (!left.ota || !right.ota) {
    if ([left, right].some((c) => c.d.circuit !== "basic")) {
      row("偏置方案", ({ circuit, ota }) => (ota ? "—" : circuit));
      row("上管 VB", ({ d, m }) =>
        d.circuit === "basic" ? "—" : fmt(m.signed(m.r.bias), "V"),
      );
    }
    if ([left, right].some((c) => c.d.id === "network")) {
      row("偏置对象", ({ d }) =>
        d.id === "network" ? apps[d.application] : "—",
      );
      row("应用偏流", (c) =>
        c.d.id !== "network"
          ? "—"
          : fmt((c === left ? l : r).ideal ? c.d.ref * c.m.r.n : c.m.o.i, "A"),
      );
    }
  }
  const copies = ({ d }: ReturnType<typeof column>) =>
    d.id === "distribution" ? d.branches.length : 0;
  const n = Math.max(copies(left), copies(right));
  for (let j = 0; j < n; j++) {
    row("支路 " + (j + 1), (c) =>
      j >= copies(c) ? "—" : fmt((c.m.o.i * c.d.branches[j]) / c.m.r.n, "A"),
    );
  }
  for (const [name, x] of left.values) {
    const y = right.values.get(name) ?? "—";
    if (
      left.ota &&
      right.ota &&
      ["复制误差", "镜像电流增益", "输出支路电流"].includes(name)
    )
      continue;
    if (
      !left.ota &&
      !right.ota &&
      ["有效跨导", "电压增益", "CMRR"].includes(name)
    )
      continue;
    entries.push([name === "输出支路电流" && n ? "输出电流合计" : name, x, y]);
  }
  const title = (s: Snapshot, k: number) =>
    (k ? "B" : "A") +
    (!item && !saved[k] ? " · 当前" : "") +
    " · " +
    experiments[s.d.id][0] +
    (s.d.id === "distribution" ? "（支路 " + (s.branch + 1) + "）" : "");
  return (
    <Modal title="电流镜与偏置 · 设计对比" close={close}>
      <div className="df-compare-body">
        <div className="df-preset-col">
          <button className={i === -1 ? "active" : ""} onClick={() => pick(-1)}>
            已存方案 A / B
          </button>
          {items.map(([name], j) => (
            <button
              key={name}
              className={i === j ? "active" : ""}
              onClick={() => pick(j)}
            >
              {j + 1}. {name}
            </button>
          ))}
        </div>
        <div className="df-compare-table-col" key={i}>
          <p className="df-compare-note">{note}</p>
          <table className="df-cmp-table">
            <thead>
              <tr>
                <th>指标</th>
                <th>
                  {title(l, 0)}
                  <small>{left.status}</small>
                </th>
                <th>
                  {title(r, 1)}
                  <small>{right.status}</small>
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([name, x, y]) => (
                <tr key={name} data-changed={x !== y}>
                  <td>{name}</td>
                  <td className="val-a">{x}</td>
                  <td className="val-b">{y}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="df-compare-foot">
            {(!kind || kind === "fixed") && (
              <button onClick={() => apply(l)}>
                加载 A {kind === "fixed" ? "· 工艺对照" : ""}
              </button>
            )}
            <button onClick={() => apply(r)}>加载 B</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
