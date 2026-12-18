import { Modal } from "../Modal";
import { useMemo, useState } from "react";
import {
  buildComparePresets,
  compareDiffDesigns,
} from "../../differential/compare";
import type { DiffDesign } from "../../differential/types";
import { experiments } from "./DiffSidebar";

export function DiffCompareModal({
  current,
  savedA,
  savedB,
  onApply,
  onClose,
}: {
  current: DiffDesign;
  savedA: DiffDesign | null;
  savedB: DiffDesign | null;
  onApply: (next: DiffDesign) => void;
  onClose: () => void;
}) {
  const presets = useMemo(() => buildComparePresets(), []);
  const [selectedPreset, setSelectedPreset] = useState<string>(
    savedA || savedB ? "custom" : presets[0].id,
  );

  const activePreset = presets.find((p) => p.id === selectedPreset) ?? null;
  const designA =
    selectedPreset === "custom" ? (savedA ?? current) : activePreset!.a;
  const designB =
    selectedPreset === "custom" ? (savedB ?? current) : activePreset!.b;

  const cmp = useMemo(
    () => compareDiffDesigns(designA, designB),
    [designA, designB],
  );

  return (
    <Modal title="设计对比 · Design A / B" close={onClose}>
      <div className="df-compare-body">
        <div className="df-preset-col">
          {(savedA || savedB) && (
            <button
              className={selectedPreset === "custom" ? "active" : ""}
              aria-pressed={selectedPreset === "custom"}
              onClick={() => setSelectedPreset("custom")}
            >
              {savedA ? "已存 A" : "当前"} / {savedB ? "已存 B" : "当前"}
            </button>
          )}
          {presets.map((pr) => (
            <button
              key={pr.id}
              className={selectedPreset === pr.id ? "active" : ""}
              aria-pressed={selectedPreset === pr.id}
              onClick={() => setSelectedPreset(pr.id)}
            >
              {pr.name}
            </button>
          ))}
        </div>

        <div className="df-compare-table-col">
          {activePreset && (
            <p className="df-compare-note">{activePreset.note}</p>
          )}
          {!activePreset && (
            <p className="df-compare-note">
              A　{experiments[designA.experiment][0]}　·　B　
              {experiments[designB.experiment][0]}
            </p>
          )}
          <table className="df-cmp-table">
            <thead>
              <tr>
                <th>核心性能指标</th>
                <th>Design A</th>
                <th>Design B</th>
                <th>模拟 IC 权衡说明</th>
              </tr>
            </thead>
            <tbody>
              {cmp.rows.map((r) => (
                <tr key={r.key}>
                  <td>
                    <b>{r.label}</b>
                  </td>
                  <td className="val-a">{r.aText}</td>
                  <td className="val-b">{r.bText}</td>
                  <td className="cmp-note">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="df-compare-foot">
            <button
              onClick={() => {
                onApply(designA);
                onClose();
              }}
            >
              加载 Design A 到画布
            </button>
            <button
              onClick={() => {
                onApply(designB);
                onClose();
              }}
            >
              加载 Design B 到画布
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
