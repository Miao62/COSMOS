import { createContext, useContext, useId, type ReactNode } from "react";
import { blue, gold, mint, dim } from "./types";

export const SelectContext = createContext({
  focus: "",
  select: (_id: string) => {},
  hover: (_id: string) => {},
});
type Basic = {
  color?: string;
  id?: string;
  onClick?: () => void;
  title?: string;
};
type Point = Basic & { x: number; y: number };
const neutral = "#a6bacc";
export function Group({
  id,
  onClick,
  title,
  children,
  color,
}: Basic & { children: ReactNode }) {
  const ctx = useContext(SelectContext),
    interactive = !!(id || onClick);
  const pick = () => {
    if (id) ctx.select(id);
    onClick?.();
  };
  if (!interactive && !title && !color) return <>{children}</>;
  return (
    <g
      color={color}
      data-part={id}
      role={interactive ? "button" : undefined}
      aria-label={title ?? id}
      tabIndex={interactive ? 0 : undefined}
      className={
        (interactive ? "st-part " : "") +
        (id && ctx.focus === id ? "is-lit" : "")
      }
      onPointerEnter={id ? () => ctx.hover(id) : undefined}
      onPointerLeave={id ? () => ctx.hover("") : undefined}
      onClick={
        interactive
          ? (e) => {
              e.stopPropagation();
              pick();
            }
          : undefined
      }
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                pick();
              }
            }
          : undefined
      }
    >
      {title && <title>{title}</title>}
      {children}
    </g>
  );
}

export function T({
  x,
  y,
  size = 14,
  anchor = "middle",
  bold,
  children,
  color,
  ...rest
}: Point & {
  size?: number;
  anchor?: "middle" | "start" | "end";
  bold?: boolean;
  children?: ReactNode;
}) {
  return (
    <Group {...rest}>
      <text
        x={x}
        y={y}
        fontFamily="var(--mono), Microsoft YaHei, sans-serif"
        fill={color ?? "currentColor"}
        fontSize={size}
        fontWeight={bold ? 600 : 400}
        textAnchor={anchor}
        dominantBaseline="central"
        stroke="none"
      >
        {children}
      </text>
    </Group>
  );
}
export function Wire({
  d,
  dash,
  flow = 0,
  color = neutral,
  ...rest
}: Basic & { d: string; dash?: boolean; flow?: number }) {
  const uid = useId(),
    live = Number.isFinite(flow) && Math.abs(flow) > 1e-18;
  return (
    <Group {...rest}>
      {(rest.id || rest.onClick) && (
        <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
      )}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dash ? "5 5" : undefined}
      />
      {live && (
        <>
          <defs>
            <marker
              id={uid}
              viewBox="0 0 10 10"
              refX={9}
              refY={5}
              markerWidth="4.5"
              markerHeight="4.5"
              orient="auto-start-reverse"
            >
              <path d="M0 0L10 5 0 10 2 5Z" fill={color} />
            </marker>
          </defs>
          <path
            className={flow < 0 ? "st-current backwards" : "st-current"}
            fill="none"
            d={d}
            stroke={color}
            strokeDasharray="4 15"
            strokeWidth="2.4"
            markerStart={flow < 0 ? "url(#" + uid + ")" : undefined}
            markerEnd={flow > 0 ? "url(#" + uid + ")" : undefined}
          />
        </>
      )}
    </Group>
  );
}
export function Dot({
  x,
  y,
  r = 3.5,
  color = neutral,
  ...rest
}: Point & { r?: number }) {
  return (
    <Group {...rest}>
      <circle cx={x} cy={y} r={r} stroke="none" fill={color} />
      {(rest.id || rest.onClick) && (
        <circle cx={x} cy={y} r={9} fill="transparent" />
      )}
    </Group>
  );
}
export function Gnd({ x, y, color = neutral, ...rest }: Point) {
  return (
    <Group {...rest}>
      <g
        transform={`translate(${x} ${y})`}
        stroke={color}
        fill="none"
        strokeWidth={1.7}
      >
        <path d="M0 0V5M-10 5H10M-7 9H7M-3 13H3" />
      </g>
    </Group>
  );
}
export function Supply({
  x,
  y,
  color = neutral,
  label = "VDD",
  ...rest
}: Point & { label?: string }) {
  return (
    <Group {...rest}>
      <path d={`M${x - 12} ${y}h24`} stroke={color} strokeWidth={1.8} />
      <T x={x} y={y - 12} color={color} size={13}>
        {label}
      </T>
    </Group>
  );
}
export function Mos({
  x,
  y,
  p = false,
  flip = false,
  name,
  gate,
  body,
  on,
  current = 0,
  color,
  ...rest
}: Point & {
  p?: boolean;
  flip?: boolean;
  name?: string;
  gate?: string;
  body?: string;
  on?: boolean;
  current?: number;
}) {
  const sign = flip ? -1 : 1,
    ink = color ?? (on ? (p ? gold : blue) : neutral),
    lead = on === false && !color ? "#667789" : ink;
  return (
    <Group {...rest}>
      <g
        transform={`translate(${x} ${y}) scale(${sign} 1)`}
        stroke={lead}
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      >
        <rect
          x="-42"
          y="-31"
          width="55"
          height="62"
          stroke="none"
          fill="transparent"
        />
        <path d="M0 -32V-14H-13M-13 14H0V32M-18 -15V15M-42 0H-18" />
        <path d="M-13 -17V17" strokeWidth={on ? 4 : 2.35} />
        <path
          stroke="none"
          fill={lead}
          d={p ? "M-10 -14l7 -4v8Z" : "M-2 14l-7 -4v8Z"}
        />
        {body && <path d="M-13 0H6" strokeWidth={1.3} strokeDasharray="3 2" />}
        {current !== 0 && Number.isFinite(current) && on !== false && (
          <path
            stroke="none"
            fill={mint}
            d={current > 0 ? "M-4 22h8l-4 7Z" : "M-4 -22h8l-4 -7Z"}
          />
        )}
      </g>
      {gate && (
        <T
          x={x - 48 * sign}
          y={y}
          anchor={flip ? "start" : "end"}
          size={13}
          color={ink}
        >
          {gate}
        </T>
      )}
      {name && (
        <T
          x={x + 10 * sign}
          y={y - (body ? 11 : 0)}
          anchor={flip ? "end" : "start"}
          size={13.5}
          color={lead}
        >
          {name}
        </T>
      )}
      {body && (
        <T
          x={x + 10 * sign}
          y={y + 3}
          anchor={flip ? "end" : "start"}
          size={11}
          color={dim}
        >
          B·{body}
        </T>
      )}
    </Group>
  );
}
type Passive = Point & { horizontal?: boolean; label?: string };
function passive(
  { x, y, horizontal, label, color = neutral, ...rest }: Passive,
  path: string,
) {
  return (
    <Group {...rest}>
      <g
        transform={`translate(${x} ${y}) rotate(${horizontal ? -90 : 0})`}
        stroke={color}
        fill="none"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
        <rect
          x="-10"
          y="-32"
          width="20"
          height="64"
          stroke="none"
          fill="transparent"
        />
      </g>
      {label && (
        <T
          x={horizontal ? x : x + 14}
          y={horizontal ? y - 17 : y}
          size={13}
          anchor={horizontal ? "middle" : "start"}
          color={color}
        >
          {label}
        </T>
      )}
    </Group>
  );
}
export const R = (props: Passive) =>
  passive(props, "M0 -32V-18L-6 -15 6 -9 -6 -3 6 3 -6 9 6 15 0 18V32");
export const Cap = (props: Passive) =>
  passive(props, "M0 -32V-4M-11 -4H11M-11 4H11M0 4V32");
export function Source({
  x,
  y,
  label,
  up = false,
  color = mint,
  ...rest
}: Point & { label?: string; up?: boolean }) {
  return (
    <Group {...rest}>
      <g
        transform={`translate(${x} ${y}) scale(1 ${up ? -1 : 1})`}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
      >
        <circle r="14" fill="#0c1622" />
        <path d="M0 -32V-14M0 14V32M0 -8V7M-5 2L0 8 5 2" />
      </g>
      {label && (
        <T x={x + 20} y={y} color={color} anchor="start" size={13}>
          {label}
        </T>
      )}
    </Group>
  );
}
export function Inv({
  x,
  y,
  label,
  color = neutral,
  ...rest
}: Point & { label?: string }) {
  return (
    <Group {...rest}>
      <g
        transform={`translate(${x} ${y})`}
        stroke={color}
        fill="#0c1724"
        strokeWidth={1.9}
      >
        <path d="M-32 0H-16M-16 -17V17L10 0Z M18 0H32" />
        <circle cx="14" r="4" />
      </g>
      {label && (
        <T x={x} y={y - 26} size={13} color={color}>
          {label}
        </T>
      )}
    </Group>
  );
}
export function Box({
  x,
  y,
  w,
  h,
  label,
  sub,
  color = neutral,
  ...rest
}: Point & { w: number; h: number; label?: string; sub?: string }) {
  return (
    <Group {...rest}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="5"
        stroke={color}
        fill="#0b1725"
        strokeWidth={1.3}
      />
      {label && (
        <T x={x + w / 2} y={y + h / 2 - (sub ? 10 : 0)} color={color}>
          {label}
        </T>
      )}
      {sub && (
        <T x={x + w / 2} y={y + h / 2 + 10} color={dim} size={12}>
          {sub}
        </T>
      )}
    </Group>
  );
}
