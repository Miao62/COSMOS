import { useLayoutEffect, type RefObject } from "react";

// Scroll only the tab strip that owns the selection. Element.scrollIntoView
// can also move outer panes, stealing the user's position in a narrow layout.
export function useActiveTrack(
  root: RefObject<HTMLElement | null>,
  selector: string,
  key: string,
) {
  useLayoutEffect(() => {
    const parent = root.current;
    if (!parent) return;
    const nodes = selector
      ? Array.from(parent.querySelectorAll<HTMLElement>(selector))
      : [parent];
    const adjust = (track: HTMLElement) => {
      const active = track.querySelector<HTMLElement>(
        '[aria-current="page"],[aria-pressed=true]',
      );
      if (!active || track.clientWidth === 0) return;
      const box = track.getBoundingClientRect(),
        row = active.getBoundingClientRect();
      if (row.width === 0) return;
      const left = box.left + 4,
        right = box.left + track.clientWidth - 4;
      if (row.left < left) track.scrollLeft -= left - row.left;
      else if (row.right > right) track.scrollLeft += row.right - right;
      const top = box.top + 3,
        bottom = box.top + track.clientHeight - 3;
      if (row.top < top) track.scrollTop -= top - row.top;
      else if (row.bottom > bottom) track.scrollTop += row.bottom - bottom;
    };
    const observer = new ResizeObserver((entries) => {
      for (const e of entries) adjust(e.target as HTMLElement);
    });
    for (const track of nodes) {
      adjust(track);
      observer.observe(track);
    }
    return () => observer.disconnect();
  }, [root, selector, key]);
}
