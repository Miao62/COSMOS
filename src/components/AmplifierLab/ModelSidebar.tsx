import type { Design, TopologyId, Patch } from "../../amplifier/types";
import {
  ids,
  models,
  design,
  loadNames,
  patches,
} from "../../amplifier/topologies";
import { Icon } from "../Icon";

const paths: Record<TopologyId, string> = {
  cs: "M15 2v4h-5v10h5v4m-4 0h8M7 5v12M2 11h5M15 4h6",
  sf: "M10 2h10m-5 0v5h-5v9h5v5m0-3h6M7 6v11M2 11h5",
  cg: "M15 1v5h-5v10h5v5m0-2h-12M7 5v11M2 11h5M15 4h6M2 8v6",
  cascode: "M15 1v3h-5v5h5v5h-5v5h5v3M7 3v7m0 3v7M2 6h5M2 16h5M15 2h6",
  "comp-cs": "M15 1v3h-5v5h5v5h-5v5h5v3M7 3v7m0 3v7M7 6H3v10h4M15 11.5h6",
};
export function ModelSidebar({
  d,
  versions,
  chooseVersion,
  set,
  select,
  focus,
}: {
  d: Design;
  versions?: import("../../amplifier/records").AmpBank[TopologyId];
  chooseVersion: (i: number) => void;
  set: (d: Design) => void;
  select: (id: TopologyId) => void;
  focus: (k: string) => void;
}) {
  const c = d.topology,
    p = d.patches,
    available = patches(d);
  const active = available.filter((x) => p[x]);
  const names: Record<Patch, [string, string]> = {
    ro1: [c === "comp-cs" ? "roN" : "ro1", "沟道长度调制"],
    ro2: [
      c === "comp-cs" ? "roP" : "ro2",
      c === "cascode" ? "上管 CLM" : "PMOS CLM",
    ],
    body: [c === "cascode" ? "gmb2" : "gmb", "体效应"],
    rs: ["RS", "源极退化"],
    rl: ["RL", "外部负载"],
    rsig: ["Rsig", "信号源内阻"],
  };
  const bind = (k: Patch) => ({
    onPointerEnter: () => focus(k === "body" ? "gmb" : k),
    onPointerLeave: () => focus(""),
  });
  return (
    <aside className="al-side">
      {versions && versions.list.length > 1 && (
        <label className="al-versions">
          <span>当前设计</span>
          <select
            aria-label="切换本章设计与跨章副本"
            value={versions.chosen}
            title={versions.list[versions.chosen]?.name}
            onChange={(e) => chooseVersion(Number(e.target.value))}
          >
            {versions.list.map((v, i) => (
              <option key={i} value={i}>
                {i ? i + " · " : ""}
                {v.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {["Base models", "Composite"].map((label, i) => (
        <section key={label}>
          <h3>{label}</h3>
          {(i ? ids.slice(3) : ids.slice(0, 3)).map((k) => (
            <button
              key={k}
              className="al-model"
              data-model={k}
              aria-pressed={c === k}
              onClick={() => select(k)}
            >
              <svg
                viewBox="0 0 23 23"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
              >
                <path d={paths[k]} />
              </svg>
              <span>
                {models[k].name}
                <small>{models[k].cn}</small>
              </span>
              {c === k && <Icon name="right" size={13} />}
            </button>
          ))}
        </section>
      ))}
      <section className="al-load">
        <h3>
          Load <small>负载</small>
        </h3>
        {models[c].loads.map((l) => (
          <button
            key={l}
            data-load={l}
            aria-pressed={d.load === l}
            onClick={() => set({ ...d, load: l })}
          >
            <i />
            {loadNames[l]}
          </button>
        ))}
      </section>
      <section className="al-patches">
        <h3>
          Patches <small>模型修正</small>
          <b title={active.map((k) => names[k][0]).join(" · ")}>
            {active.length}
          </b>
        </h3>
        {available.map((k) => (
          <div key={k}>
            <button
              role="switch"
              data-patch={k}
              aria-checked={p[k]}
              {...bind(k)}
              onClick={() => set({ ...d, patches: { ...p, [k]: !p[k] } })}
            >
              <code>{names[k][0]}</code>
              {names[k][1]}
              <i />
            </button>
            {k === "body" && p.body && (
              <div className="al-tie">
                <span>Body Tie</span>
                <select
                  aria-label="Body Tie"
                  value={d.tie}
                  onChange={(e) =>
                    set({ ...d, tie: e.target.value as Design["tie"] })
                  }
                >
                  <option value="ground">AC GND</option>
                  <option value="source">Tied to Source</option>
                </select>
              </div>
            )}
          </div>
        ))}
      </section>
      <button className="al-reset" onClick={() => set(design(c, true))}>
        <Icon name="undo" size={14} />
        恢复理想模型
      </button>
    </aside>
  );
}
