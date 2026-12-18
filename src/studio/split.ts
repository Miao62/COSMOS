// Pixel budgets refer to drawable space. The toolbars, probe and caption
// are measured separately so adding or removing a row doesn't eat a trace.
export type ScopeKind =
  | "trace"
  | "timing"
  | "bode"
  | "plane"
  | "strip"
  | "network"
  | "spectral"
  | "path";
export type ScopeBudget = {
  width: number;
  height: number;
  kind: ScopeKind;
  lanes?: number;
  aspect?: number;
  above?: number;
  below?: number;
};
export type ScopeFit = {
  height: number;
  min: number;
  max: number;
  auto: number;
};
const clamp = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));

export function fitScope({
  width,
  height,
  kind,
  lanes = 0,
  aspect = 0,
  above = 0,
  below = 0,
}: ScopeBudget): ScopeFit {
  const h = Math.max(1, Math.floor(height));
  const w = Math.max(1, Math.floor(width));
  const room = Math.max(1, h - above - below);
  let desired = room * 0.365;
  let plotMin = 98;
  let schematicMin = 133;
  switch (kind) {
    case "strip":
      desired = clamp(h * 0.175, h < 432 ? 72 : 87, 150);
      plotMin = h < 432 ? 70 : 84;
      schematicMin = 176;
      break;
    case "network":
      desired = h * 0.368;
      plotMin = 168;
      schematicMin = 211;
      break;
    case "spectral":
      desired = h * (lanes > 1 ? 0.522 : 0.464);
      plotMin = lanes > 1 ? 190 : 168;
      schematicMin = 158;
      break;
    case "bode":
      desired = room * 0.5;
      plotMin = 136;
      break;
    case "plane":
      desired = room * 0.47;
      plotMin = 125;
      break;
    case "timing":
      desired = Math.max(room * 0.415, Math.min(room * 0.55, 39 + 31 * lanes));
      plotMin = Math.min(154, 45 + lanes * 17);
      break;
    case "path":
      desired = Math.min(218, room * 0.44);
      plotMin = 121;
      break;
  }
  // A wide circuit runs out of width before it runs out of height. Give
  // unused space back to the scope, especially on a tall, narrow display.
  if (aspect > 0)
    desired = Math.max(desired, Math.min(room * 0.61, room - w / aspect - 14));

  // Keep both panes reachable even when a very small screen or a multi-row
  // header leaves less space than the nominal minimums.
  // Leave space for the axes even if the legend wraps at small widths.
  const budget = Math.max(h * 0.47, Math.min(h * 0.62, below + 85));
  const min = Math.min(h - 1, Math.round(Math.min(budget, below + plotMin)));
  const max = Math.min(
    h,
    Math.max(min, h - Math.round(Math.min(h * 0.46, above + schematicMin))),
  );
  return {
    height: h,
    min,
    max,
    auto: clamp(Math.round(desired + below), min, max),
  };
}

// Store the unconstrained proportion, not the clamped number of pixels.
// Shrinking a window and growing it again must preserve the user's split.
export function scopeHeight(fit: ScopeFit, ratio?: number) {
  return ratio === undefined || !Number.isFinite(ratio)
    ? fit.auto
    : clamp(Math.round(ratio * fit.height), fit.min, fit.max);
}
