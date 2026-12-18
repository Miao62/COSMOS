import { createContext, useContext, type ReactNode } from "react";
import type { Design } from "../../mirror/model";

export type Knob = keyof Design | "ratio" | `copies-${number}`;
export const branchKey = (i: number): Knob =>
  i ? `copies-${i + 1}` : "copies";
export const ratioKey = (d: Design): Knob => (d.array ? "copies" : "ratio");
export const biasKey = (d: Design): Knob =>
  d.bias === "manual"
    ? "vb"
    : d.circuit === "cascode"
      ? "bias"
      : d.bias === "auto"
        ? "extra"
        : d.bias === "scale"
          ? "scale"
          : d.bias === "resistor"
            ? "res"
            : "bias";

export const Links = createContext<{
  active?: Knob;
  jump: (target: Knob) => void;
  branch: number;
}>({ jump: () => {}, branch: 0 });

// A keyboard-accessible hit area, specified in the same coordinate system as
// the schematic. Hover, keyboard focus and inspector focus share one highlight.
export function Node({
  target,
  title,
  x,
  y,
  w,
  h,
  selected,
}: {
  target: Knob;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  selected?: boolean;
}) {
  const { active, jump } = useContext(Links);
  return (
    <g
      role="button"
      tabIndex={0}
      className="mx-node"
      data-target={target}
      data-current={selected ?? active === target}
      aria-label={title}
      onClick={() => jump(target)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          jump(target);
        }
      }}
    >
      <title>{title}</title>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={9} />
    </g>
  );
}

export function Reading({
  target,
  title,
  children,
  className,
}: {
  target: Knob;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const { active, jump } = useContext(Links);
  return (
    <button
      type="button"
      title={title}
      data-target={target}
      data-current={active === target}
      className={"mx-reading " + (className ?? "")}
      onClick={() => jump(target)}
    >
      {children}
    </button>
  );
}
