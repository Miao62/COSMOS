import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { locateControl } from "../Experiment/locate";
import { design, type Design, type Lesson } from "../../mirror/model";
import type { Transfer } from "../../studio/types";
import { branchKey, type Knob } from "./Links";
import {
  chart,
  diagram,
  fromTransfer,
  initial,
  record,
  revise,
  snapshot,
  travel,
  type History,
  type Snapshot,
} from "./session";

export function useBench(visible: boolean, transfer?: Transfer | null) {
  const [id, choose] = useState<Lesson>("basic");
  const [bank, store] = useState<Partial<Record<Lesson, History>>>(() => ({
    basic: initial("basic"),
  }));
  const h = bank[id]!;
  const [saved, save] = useState<(Snapshot | null)[]>([null, null]);
  const [compare, open] = useState(false);
  const [phase, play] = useState<number | null>(null);
  const [active, light] = useState<Knob>();
  const root = useRef<HTMLElement>(null);
  const [adjusting, adjust] = useState(false);
  const [reveal, seek] = useState<Knob>();
  const [pending, aim] = useState<{ key: Knob } | null>(null);
  const drag = useRef<number | undefined>(undefined);
  const sequence = useRef(0);
  const update = (fn: (h: History) => History) =>
    store((old) => ({ ...old, [id]: fn(old[id]!) }));
  const ui = (patch: Partial<Snapshot>) =>
    update((h) => ({ ...h, current: { ...h.current, ...patch } }));
  function set(d: Design, branch?: number) {
    play(null);
    const key = drag.current;
    const before = h.current.d;
    if (id === "distribution" && d.branches.length !== before.branches.length) {
      light(undefined);
      if (d.branches.length > before.branches.length)
        seek(branchKey(d.branches.length - 1));
    }
    if (!before.mis && d.mis) seek("dv");
    if (!before.clm && d.clm) seek("lambda");
    if (!before.finite && d.finite && id === "ota") seek("rss");
    if (!before.body && d.body && d.small) seek("gmb");
    update((h) => record(h, revise(h.current, d, branch), key));
  }
  function toggle(ideal: boolean) {
    play(null);
    update((h) => record(h, { ...h.current, ideal }));
  }
  function onView(view: string) {
    play(null);
    ui(diagram(h.current, view));
  }
  function change(tab: string) {
    play(null);
    ui(chart(h.current, tab));
  }
  function clear() {
    play(null);
    light(undefined);
    drag.current = undefined;
    open(false);
  }
  function navigate(next: Lesson) {
    clear();
    root.current?.scrollTo(0, 0);
    root.current?.querySelector(".dx-main")?.scrollTo(0, 0);
    store((old) => (old[next] ? old : { ...old, [next]: initial(next) }));
    choose(next);
  }
  const apply = useCallback((s: Snapshot) => {
    const next = s.d.id;
    clear();
    store((old) => ({ ...old, [next]: record(old[next] ?? initial(next), s) }));
    choose(next);
    root.current?.scrollTo(0, 0);
    root.current?.querySelector(".dx-main")?.scrollTo(0, 0);
    root.current?.querySelector(".dx-right .dx-scroll")?.scrollTo(0, 0);
  }, []);
  useEffect(() => {
    if (!transfer) return;
    const incoming = fromTransfer(transfer);
    if (incoming) apply(incoming);
  }, [transfer, apply]);
  useEffect(() => {
    if (!visible) play(null);
    const finish = () => {
      drag.current = undefined;
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
    return () => {
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
    };
  }, [visible]);
  function start(e: PointerEvent<HTMLElement>) {
    if ((e.target as Element).closest('input[type="range"],.dx-graph svg'))
      drag.current = ++sequence.current;
  }
  function move(redo = false) {
    clear();
    update((h) => travel(h, redo));
  }
  useEffect(() => {
    if (!visible || compare) return;
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        document.querySelector(".backdrop,.splash") ||
        (e.target instanceof HTMLInputElement && e.target.type === "text")
      )
        return;
      if (e.key === "Escape") {
        light(undefined);
        play(null);
        ui({ level: "精简" });
        return;
      }
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === "y" || k === "z")) {
        e.preventDefault();
        move(k === "y" || e.shiftKey);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  function focus(e: FocusEvent<HTMLElement>) {
    const k = (e.target as HTMLElement)
      .closest<HTMLElement>("[data-knob]")
      ?.dataset.knob?.slice("mirror-".length) as Knob | undefined;
    if (!k) return;
    light(k);
    if (id === "distribution") {
      const i = h.current.d.branches.findIndex((_, i) => branchKey(i) === k);
      if (i >= 0 && i !== h.current.branch) ui({ branch: i });
    }
  }
  function jump(target: Knob, edit = true) {
    const el = root.current?.querySelector<HTMLElement>(
      '[data-knob="mirror-' + target + '"]',
    );
    if (!el) return;
    for (let p = el.parentElement; p; p = p.parentElement)
      if (p instanceof HTMLDetailsElement) p.open = true;
    light(target);
    const field = el.matches("select,button")
      ? el
      : el.querySelector<HTMLElement>(
          'input:not([type="range"]),select,button[aria-pressed=true]',
        );
    if (edit) field?.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  useLayoutEffect(() => {
    if (!reveal) return;
    jump(reveal, false);
    seek(undefined);
  }, [reveal]);
  function locate(key: Knob, plot: string) {
    change(plot);
    aim({ key });
  }
  useLayoutEffect(() => {
    if (!pending) return;
    const { key } = pending;
    const control =
      root.current?.querySelector<HTMLElement>(
        '[data-knob="mirror-' + key + '"]',
      ) ??
      root.current?.querySelector<HTMLElement>(
        '[data-mirror-patch="' + key + '"]',
      );
    if (locateControl(control)) light(key);
    aim(null);
  }, [pending]);
  function sections() {
    const lab = root.current;
    const right = lab?.querySelector(".dx-right"),
      top = lab?.querySelector(".dx-left");
    if (!lab || !right || !top) return;
    const offset =
      right.getBoundingClientRect().top - top.getBoundingClientRect().bottom;
    lab.scrollTo(0, adjusting ? 0 : lab.scrollTop + offset);
  }
  function reset() {
    apply(snapshot(design(id)));
    root.current
      ?.querySelectorAll<HTMLDetailsElement>(".dx-right details")
      .forEach((el) => {
        el.open = false;
      });
  }
  function saveSlot(i: number) {
    const value = structuredClone(h.current);
    save((s) => s.map((v, k) => (i === k ? value : v)));
  }
  return {
    root,
    adjusting,
    sections,
    locate,
    watch: () => adjust((root.current?.scrollTop ?? 0) > 200),
    start,
    focus,
    links: { active, jump, branch: h.current.branch },
    canUndo: !!h.past.length,
    canRedo: !!h.future.length,
    move,
    navigate,
    set,
    toggle,
    change,
    onView,
    reset,
    apply,
    phase,
    play,
    saved,
    save: saveSlot,
    compare,
    open,
    s: h.current,
    show: (level: string) => ui({ level }),
  };
}
