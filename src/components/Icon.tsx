import type { CSSProperties } from "react";
const paths = {
  layers: "m3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  undo: "m9 4-6 6 6 5 M4 10h9c5 0 7 3 7 8",
  redo: "m15 4 6 6-6 5 M20 10h-9c-5 0-7 3-7 8",
  save: "M4 3h13l3 3v15H4z M8 3v6h8V3 M8 20v-7h8v7",
  chevron: "m8 10 4 4 4-4",
  right: "m9 6 6 6-6 6",
  close: "m6 6 12 12M6 18 18 6",
  pulse: "M2 13h5l3-8 4 14 3-7h5",
  static: "M2 17h6V7h8v10h6",
  lock: "M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3",
  unlock: "M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0",
  panel: "M3 4h18v16H3z M15 4v16",
  switch: "M3 6h18 M3 17h18 M8 3v6 M16 14v6",
  grid: "M3 4h18v16H3z M3 10h18 M9 4v16",
  cpu: "M6 6h12v12H6z M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3",
  tree: "M4 4h5v5H4z M14 4h6v5h-6z M14 15h6v5h-6z M6 9v8h8 M9 6h5",
  pointer: "m5 3 14 10-7 1-3 7z",
  hand: "M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 4-2 7-6 7h-2c-2 0-3-1-5-4l-4-5a1.6 1.6 0 0 1 2-2z",
  expand: "M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7",
  collapse: "M20 4l-7 7m0-6v6h6M4 20l7-7m-6 0h6v6",
  play: "M7 4v16l12-8z",
  pause: "M8 5v14M16 5v14",
  previous: "M6 5v14m12-14L8 12l10 7z",
  next: "M18 5v14M6 5l10 7-10 7z",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  fit: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  mos: "M5 12h5M10 6v12M13 6v12M13 7h5V2m-5 15h5v5",
  key: "M2 5h20v14H2z M5 9h1m3 0h1m3 0h1m3 0h1M6 14h2m2 0h7",
  check: "m4 12 5 5L20 6",
  max: "M5 5h14v14H5z",
  restore: "M5 8h11v11H5z M8 8V5h11v11h-3",
  edit: "m4 16 12-12 4 4L8 20l-5 1z",
  scope: "M2 12h5l3-6 4 12 3-6h5",
  info: "M12 10v7m0-11v1",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  dots: "M4 12h1m6 0h1m6 0h1",
};
export type IconName = keyof typeof paths;
export function Icon({
  name,
  size = 16,
  style,
}: {
  name: IconName;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Mark() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m5 25 10-18 19 8-9 18-20-8 29-10M15 7l10 26"
        stroke="#8bbcf0"
        strokeWidth="1.2"
      />
      {[
        [5, 25],
        [15, 7],
        [34, 15],
        [25, 33],
      ].map(([x, y]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="2.7"
          fill="#b7daff"
          stroke="#0b1018"
          strokeWidth="1"
        />
      ))}
    </svg>
  );
}
