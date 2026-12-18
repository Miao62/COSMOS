import { Icon, type IconName } from "../Icon";
import { useLayoutEffect, useRef } from "react";
import { defaultDiffDesign } from "../../differential/solver";
import type {
  DiffDesign,
  DiffExperimentId as Id,
  DiffPatches,
} from "../../differential/types";
export const experiments: Record<Id, [string, string, IconName, string]> = {
  basic: ["基础差分对", "Current Steering", "tree", "电流"],
  signals: ["共模与差模", "Signal Decomposition", "scope", "波形"],
  vp: ["公共源极节点", "VP Explorer", "pulse", "VP"],
  degenerated: ["源极退化", "Source Degeneration", "layers", "Gm"],
  "common-mode": ["共模响应", "Finite Tail Resistance", "switch", "矩阵"],
  mismatch: ["失配与 CMRR", "Mismatch & Rejection", "grid", "热力图"],
  icmr: ["输入范围与摆幅", "Headroom & Swing", "static", "余量"],
  "active-load": ["有源负载", "Active Loads", "cpu", "负载"],
  cascode: ["共源共栅", "Cascode Pair", "layers", "叠接"],
  frequency: ["高频共模响应", "Tail Capacitance", "pulse", "频响"],
  vga: ["可变增益放大器", "VGA", "switch", "增益"],
  gilbert: ["吉尔伯特单元", "Gilbert Cell", "grid", "增益"],
};
export const loads = {
  resistor: "电阻",
  diode: "二极管",
  "pmos-cs": "恒流源",
  hybrid: "混合",
};
export const patchList: [keyof DiffPatches, string, string][] = [
  ["rs", "源极退化", "Rₛ"],
  ["rss", "有限尾阻", "Rₛₛ"],
  ["mismatch", "器件失配", "Δ"],
  ["clm", "沟道长度调制", "rₒ"],
  ["body", "体效应", "gₘᵦ"],
  ["cp", "尾寄生电容", "Cₚ"],
];
export function DiffSidebar({
  d,
  select,
  set,
  reveal,
}: {
  d: DiffDesign;
  select: (id: Id) => void;
  set: (d: DiffDesign) => void;
  reveal: (key: keyof DiffPatches) => void;
}) {
  const id = d.experiment;
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const bar = nav.current!;
    function revealActive() {
      const selected = bar.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!selected || bar.scrollWidth <= bar.clientWidth) return;
      const view = bar.getBoundingClientRect(),
        item = selected.getBoundingClientRect();
      if (item.left < view.left || item.right > view.right)
        bar.scrollLeft += (item.left + item.right - view.left - view.right) / 2;
    }
    const observer = new ResizeObserver(revealActive);
    observer.observe(bar);
    revealActive();
    return () => observer.disconnect();
  }, [id]);
  function slide(dir: number) {
    const bar = nav.current!;
    bar.scrollLeft += dir * Math.max(125, bar.clientWidth - 95);
  }
  return (
    <aside className="dx-left">
      <div className="dx-scroll">
        <div className="dx-book">
          <span>04</span>
          <div>
            差分实验室<small>DIFFERENTIAL LAB</small>
          </div>
        </div>
        <div className="dx-rail">
          <button
            className="dx-step-nav"
            aria-label="向前浏览实验"
            onClick={() => slide(-1)}
          >
            <Icon name="right" size={13} />
          </button>
          <nav ref={nav} className="dx-experiments" aria-label="差分实验">
            {(Object.keys(experiments) as Id[]).map((k, i) => {
              const [label, title, icon] = experiments[k];
              return (
                <div key={k}>
                  {[0, 3, 10].includes(i) && (
                    <div className="dx-section">
                      {i === 0
                        ? "电流分配"
                        : i === 3
                          ? "对称性与余量"
                          : "组合应用"}
                    </div>
                  )}
                  <button
                    className="dx-nav"
                    title={title}
                    aria-pressed={k === id}
                    data-experiment={k}
                    onClick={() => select(k)}
                  >
                    <Icon name={icon} size={16} />
                    {label}
                    {k === id && <i />}
                  </button>
                </div>
              );
            })}
          </nav>
          <button
            className="dx-step-nav"
            aria-label="向后浏览实验"
            onClick={() => slide(1)}
          >
            <Icon name="right" size={13} />
          </button>
        </div>
        {!["gilbert", "vga"].includes(id) && !d.patches.pseudoDiff && (
          <div className="dx-patches">
            <div className="dx-section">
              模型选项{" "}
              <small>
                {patchList.filter(([k]) => d.patches[k]).length} / 6
              </small>
            </div>
            {patchList.map(([key, label, s]) => (
              <button
                className="dx-switch"
                data-diff-patch={key}
                aria-pressed={d.patches[key]}
                key={key}
                title={label + " · " + s}
                aria-label={label + "模型"}
                onClick={() => {
                  const values = { ...d.values };
                  if (
                    key === "rss" &&
                    !d.patches.rss &&
                    !Number.isFinite(values.rss)
                  )
                    values.rss = defaultDiffDesign().values.rss;
                  if (
                    key === "clm" &&
                    !d.patches.clm &&
                    !Number.isFinite(values.ro)
                  )
                    values.ro = defaultDiffDesign().values.ro;
                  set({
                    ...d,
                    values,
                    patches: { ...d.patches, [key]: !d.patches[key] },
                  });
                  if (!d.patches[key]) reveal(key);
                }}
              >
                <span>{label}</span>
                <small>{s}</small>
                <i />
              </button>
            ))}
          </div>
        )}
        {d.patches.pseudoDiff && (
          <button
            data-diff-patch="pseudoDiff"
            className="dx-btn"
            onClick={() =>
              set({ ...d, patches: { ...d.patches, pseudoDiff: false } })
            }
          >
            接入尾电流源
          </button>
        )}
      </div>
    </aside>
  );
}
