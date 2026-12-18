import { useEffect, useState } from "react";
import { Icon } from "../Icon";

// A layout gesture must not mutate the design, saved slots, or undo history.
export function useGraphView(scope: string, visible: boolean) {
  const [enlarged, zoom] = useState(false);
  const [revision, renew] = useState(0);
  function restore() {
    zoom(false);
    renew((x) => x + 1);
  }
  useEffect(() => zoom(false), [scope]);
  useEffect(() => {
    if (!visible || !enlarged) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector(".splash,.backdrop,dialog[open]") ||
        (event.target as HTMLElement)?.matches(
          "input:not([type=range]),select,textarea,[contenteditable]",
        )
      )
        return;
      event.preventDefault();
      zoom(false);
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [visible, enlarged]);
  const button = (
    <button
      type="button"
      className="dx-fit"
      aria-expanded={enlarged}
      aria-label={enlarged ? "还原布局" : "放大曲线"}
      title={enlarged ? "还原布局 · Esc" : "放大曲线"}
      onClick={() => zoom((v) => !v)}
    >
      <Icon name={enlarged ? "restore" : "fit"} size={15} />
    </button>
  );
  return { button, revision, enlarged, restore };
}
