// Vite-only harness. No test hooks are needed in the shipped application.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MirrorLab } from "../src/components/MirrorLab";
import type { Transfer } from "../src/studio/types";

function Source() {
  const [transfer, send] = useState<Transfer | null>(null);
  return (
    <>
      <button
        data-fixture-transfer
        onClick={() =>
          send({
            target: "current-mirror-lab",
            name: "基准样例",
            values: { ref: 2.75e-6, ratio: 14.25 },
          })
        }
      >
        复制基准样例
      </button>
      <MirrorLab visible transfer={transfer} go={() => {}} toDiff={() => {}} />
    </>
  );
}
export function mount() {
  const stage = document.createElement("div");
  Object.assign(stage.style, {
    position: "fixed",
    inset: "0",
    display: "flex",
    flexDirection: "column",
    background: "#101620",
    zIndex: "1000",
  });
  document.body.append(stage);
  createRoot(stage).render(<Source />);
}
