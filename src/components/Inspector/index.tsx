import { useEffect, useMemo, useState } from "react";
import { truthPage, rowIndex } from "../../core/simulator";
import type {
  Inputs,
  Netlist,
  Project,
  Simulation,
  SP,
} from "../../core/types";
import type { Target } from "../../store/editor";
import { Icon } from "../Icon";
import { InputDock } from "../InputDock";
function Tree({ n, select }: { n: SP; select: (n: SP) => void }) {
  return (
    <li>
      <button onClick={() => select(n)}>
        {n.kind === "device" ? (n.inv ? "~" : "") + n.gate : n.kind}
      </button>
      {"children" in n && (
        <ul>
          {n.children.map((c) => (
            <Tree key={c.uid} n={c} select={select} />
          ))}
        </ul>
      )}
    </li>
  );
}
export function Inspector({
  p,
  net,
  sim,
  change,
  collapse,
  select,
}: {
  p: Project;
  net: Netlist;
  sim: Simulation;
  change: (v: Inputs) => void;
  collapse: () => void;
  select: (t: Target) => void;
}) {
  const [page, setPage] = useState(0n),
    [tree, setTree] = useState(false),
    [side, setSide] = useState<"pun" | "pdn">("pdn");
  const index = rowIndex(net.vars, p.inputs),
    count = 1n << BigInt(net.vars.length),
    limit = net.vars.length <= 6 ? 64 : 16;
  useEffect(() => setPage(index / BigInt(limit)), [index, net, limit]);
  const safe = page * BigInt(limit) >= count ? 0n : page,
    rows = useMemo(
      () => truthPage(net, safe * BigInt(limit), limit),
      [net, safe, limit],
    );
  const pm = net.devices.filter(
      (d) => d.stage === "core" && d.side === "pun",
    ).length,
    nm = net.devices.filter(
      (d) => d.stage === "core" && d.side === "pdn",
    ).length;
  return (
    <aside className="inspector">
      <div className="inspector-title">
        <h3>
          <Icon name="pulse" />
          Readouts
        </h3>
        <button
          className="icon-btn"
          aria-label="Collapse inspector"
          onClick={collapse}
        >
          <Icon name="right" size={15} />
        </button>
      </div>
      <div className="inspect-scroll">
        <section className="monitor">
          <div className="logic-card">
            <span>
              Y <small>输出电平</small>
            </span>
            <strong data-readout data-signal={sim.output}>
              {sim.output}
            </strong>
            <small>
              {
                {
                  1: "Logic high",
                  0: "Logic low",
                  Z: "高阻态",
                  X: "上下拉冲突",
                }[sim.output]
              }
            </small>
          </div>
          <div className="logic-card">
            <span>
              MOS <small>晶体管</small>
            </span>
            <strong>{net.devices.length}</strong>
            <small>
              核心 {pm}P + {nm}N
            </small>
          </div>
        </section>
        <InputDock vars={net.vars} bits={p.inputs} change={change} />
        <section>
          <h3>
            <Icon name="grid" /> Truth table{" "}
            <small>{count.toString()} rows</small>
          </h3>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {net.vars.map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                  <th>Y</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={String(r.i)}
                    className={r.i === index ? "current" : ""}
                    onClick={() => change(r.inputs)}
                    tabIndex={0}
                    aria-label={
                      "Input vector " +
                      net.vars.map((v) => r.inputs[v]).join("")
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        change(r.inputs);
                      }
                    }}
                  >
                    {net.vars.map((v) => (
                      <td key={v}>{r.inputs[v]}</td>
                    ))}
                    <td className="ycell">{r.y}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {net.vars.length > 6 && (
            <div className="pager">
              <button disabled={safe === 0n} onClick={() => setPage(safe - 1n)}>
                ‹
              </button>
              <code>Page {String(safe + 1n)}</code>
              <button
                disabled={(safe + 1n) * BigInt(limit) >= count}
                onClick={() => setPage(safe + 1n)}
              >
                ›
              </button>
            </div>
          )}
        </section>
        <section>
          <h3>
            <Icon name="cpu" /> Topology
          </h3>
          <div className="metric">
            <span>输入 / 输出反相器</span>
            <b>
              {net.inputInv} / {net.outputInv}
            </b>
          </div>
          <div className="metric">
            <span>最大串联数</span>
            <b>
              PUN {net.stack.pun} <em>/</em> PDN {net.stack.pdn}
            </b>
          </div>
          {Math.max(net.stack.pun, net.stack.pdn) > 4 && (
            <div className="warning">串联器件超过四个。</div>
          )}
          <div className="metric">
            <span>逻辑级数</span>
            <b>{net.depth}</b>
          </div>
        </section>
        <section className="tree-section">
          <button
            className="tree-toggle"
            onClick={() => setTree(!tree)}
            aria-expanded={tree}
          >
            <Icon name="tree" /> SP-Tree <Icon name="chevron" />
          </button>
          {tree && (
            <>
              <div className="seg tiny">
                {(["pdn", "pun"] as const).map((s) => (
                  <button
                    key={s}
                    className={s === side ? "active" : ""}
                    onClick={() => setSide(s)}
                  >
                    {s.toUpperCase()}
                  </button>
                ))}
              </div>
              <ul className="tree">
                <Tree
                  n={net.topology[side]}
                  select={(n) => select({ uid: n.uid, side })}
                />
              </ul>
            </>
          )}
        </section>
      </div>
    </aside>
  );
}
