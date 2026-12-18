export const SPLASH_TOTAL_MS = 3680;
export const SPLASH_MOTTO_IN_MS = 1320;
export const SPLASH_FLOW_LIT_START_MS = 1720;
export const SPLASH_FLOW_STAGGER_MS = 85;
export const SPLASH_REST_EXIT_START_MS = 2200;
export const SPLASH_REST_EXIT_END_MS = 2520;
export const SPLASH_BAR_IN_START_MS = 2260;
export const SPLASH_BAR_IN_END_MS = 2520;
export const SPLASH_PORTAL_HANDOFF_MS = 2820;
export const SPLASH_PORTAL_LAUNCH_MS = 2960;

export interface PortalOrigin {
  ox: number;
  oy: number;
  rx0: number;
  ry0: number;
  stroke0: number;
}

export interface CosmosSplashFrame {
  // Beat 1 & 2 chrome fade-out before FLOW hold
  headerOpacity: number;
  lineOpacity: number;
  optionsOpacity: number;
  // Beat 2: motto reveal & motionless FLOW initial illumination (0..1 per letter F, L, O, W)
  mottoOpacity: number;
  flowGlow: [number, number, number, number];
  // Beat 3: non-FLOW suffix letters dissolve cleanly in place (pure GPU opacity, zero layout shift)
  restOpacity: number;
  // Beat 3: symmetrical luminous horizontal bars framing the full motto span
  barReveal: number; // 0..1 GPU scaleX draw progress from center out
  barOpacity: number;
  // Beat 4: O glyph -> live transparent cutout aperture handoff & camera fly-through
  domOOpacity: number;
  portalGlyphOpacity: number;
  portalOpenFrac: number; // 0 = curtain closed, >0 = animated cutout revealing COSMOS
  portalRx: number;
  portalRy: number;
  portalStrokeWidth: number;
  haloOpacity: number;
  rimOpacity: number;
  scrimOpacity: number;
  // Camera fly-through push for F / L / W and horizontal bars (origin locked to O's center)
  flyScale: number;
  flyOpacity: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp(t, 0, 1);
  return 1 - k * k * k;
}

function easePortalExpand(t: number): number {
  const u = clamp(t, 0, 1);
  // Spread the travel over more frames while keeping a smooth launch.
  return u * u * (1.65 - 0.65 * u);
}

export function maxCornerDistance(
  ox: number,
  oy: number,
  stageW: number,
  stageH: number,
): number {
  const dx = Math.max(ox, stageW - ox);
  const dy = Math.max(oy, stageH - oy);
  return Math.hypot(dx, dy);
}

export function sampleCosmosSplash(
  elapsedMs: number,
  stageW: number,
  stageH: number,
  origin: PortalOrigin,
): CosmosSplashFrame {
  const t = clamp(elapsedMs, 0, SPLASH_TOTAL_MS);

  // Beat 2: Subtitle enters cleanly
  const mottoOpacity = smoothstep(
    SPLASH_MOTTO_IN_MS,
    SPLASH_MOTTO_IN_MS + 520,
    t,
  );

  // Motionless left-to-right self-illumination for F, L, O, W (zero float/bounce)
  const flowGlow = [0, 1, 2, 3].map((i) => {
    const start = SPLASH_FLOW_LIT_START_MS + i * SPLASH_FLOW_STAGGER_MS;
    return smoothstep(start, start + 380, t);
  }) as [number, number, number, number];

  // Beat 3: Non-FLOW letters dissolve cleanly in place (pure opacity -> zero CPU text blur!)
  const restExit = smoothstep(
    SPLASH_REST_EXIT_START_MS,
    SPLASH_REST_EXIT_END_MS,
    t,
  );
  const restOpacity = 1 - restExit;

  // Main title stays 100% present throughout Beats 1-3 (only flies out cleanly with the stage during Beat 4 O zoom)
  const headerOpacity = 1;
  const lineExit = smoothstep(
    SPLASH_REST_EXIT_START_MS,
    SPLASH_REST_EXIT_END_MS + 40,
    t,
  );
  const lineOpacity = 1 - lineExit;
  const optionsOpacity =
    1 - smoothstep(SPLASH_PORTAL_HANDOFF_MS, SPLASH_PORTAL_LAUNCH_MS + 60, t);

  // Symmetrical luminous horizontal bars draw cleanly outward via pure GPU scaleX
  const barDrawRaw = clamp(
    (t - SPLASH_BAR_IN_START_MS) /
      (SPLASH_BAR_IN_END_MS - SPLASH_BAR_IN_START_MS),
    0,
    1,
  );
  const barReveal = easeOutCubic(barDrawRaw);
  const barOpacity = smoothstep(
    SPLASH_BAR_IN_START_MS,
    SPLASH_BAR_IN_START_MS + 160,
    t,
  );

  // Beat 3 -> 4 handoff: O ring aligns pixel-for-pixel with DOM O and inhales subtly (-4.5%)
  const handoffFrac = smoothstep(
    SPLASH_PORTAL_HANDOFF_MS,
    SPLASH_PORTAL_LAUNCH_MS - 15,
    t,
  );
  const pinchPhase = clamp(
    (t - SPLASH_PORTAL_HANDOFF_MS) /
      (SPLASH_PORTAL_LAUNCH_MS - SPLASH_PORTAL_HANDOFF_MS),
    0,
    1,
  );
  const pinchScale = 1 - 0.045 * Math.sin(Math.PI * pinchPhase);

  // Beat 4: O accelerates into a live transparent cutout aperture clearing all 4 corners
  const portalSpan = SPLASH_TOTAL_MS - SPLASH_PORTAL_LAUNCH_MS - 30;
  const portalRaw = clamp((t - SPLASH_PORTAL_LAUNCH_MS) / portalSpan, 0, 1);
  const portalEase = easePortalExpand(portalRaw);
  const portalOpenFrac = smoothstep(0.015, 0.16, portalRaw);

  const cornerDist = maxCornerDistance(origin.ox, origin.oy, stageW, stageH);
  const baseAspect = clamp(origin.rx0 / Math.max(1, origin.ry0), 0.72, 1.0);
  const liveAspect =
    baseAspect + (0.9 - baseAspect) * smoothstep(0, 0.75, portalRaw);
  const maxRx = cornerDist * 1.22;
  const maxRy = maxRx / liveAspect;

  const preRx = origin.rx0 * pinchScale;
  const preRy = origin.ry0 * pinchScale;
  const portalRx =
    portalRaw <= 0 ? preRx : preRx + (maxRx - preRx) * portalEase;
  const portalRy =
    portalRaw <= 0 ? preRy : preRy + (maxRy - preRy) * portalEase;

  // Match letter stroke at handoff, then taper cleanly into a crisp COSMOS sapphire rim
  const rimTaper = 1 - 0.28 * smoothstep(80, 680, portalRx);
  const portalStrokeWidth =
    portalRaw <= 0
      ? origin.stroke0 * (0.96 + 0.08 * handoffFrac)
      : origin.stroke0 +
        (3.0 * rimTaper - origin.stroke0) * smoothstep(0, 0.22, portalRaw);

  const domOOpacity = 1 - smoothstep(0.35, 0.92, handoffFrac);
  const portalGlyphOpacity =
    handoffFrac * (1 - smoothstep(0.02, 0.22, portalRaw));

  const haloIn = smoothstep(
    SPLASH_PORTAL_HANDOFF_MS - 120,
    SPLASH_PORTAL_LAUNCH_MS - 20,
    t,
  );
  const haloOut = 1 - smoothstep(0.0, 0.26, portalRaw);
  const haloOpacity = haloIn * haloOut;

  const rimIn = smoothstep(0.0, 0.1, portalRaw);
  const rimOut = 1 - smoothstep(0.68, 0.96, portalRaw);
  const rimOpacity = rimIn * rimOut;

  const scrimOpacity = 1 - smoothstep(0.91, 1.0, portalRaw);

  // Camera fly-through push: gentle scale on small FLOW row (capped to avoid giant text re-rasterization!)
  const flyPush = Math.pow(clamp(portalRaw / 0.46, 0, 1), 1.45);
  const flyScale = 1 + 0.68 * flyPush;
  const flyOpacity = 1 - smoothstep(0.05, 0.42, portalRaw);

  return {
    headerOpacity,
    lineOpacity,
    optionsOpacity,
    mottoOpacity,
    flowGlow,
    restOpacity,
    barReveal,
    barOpacity,
    domOOpacity,
    portalGlyphOpacity,
    portalOpenFrac,
    portalRx,
    portalRy,
    portalStrokeWidth,
    haloOpacity,
    rimOpacity,
    scrimOpacity,
    flyScale,
    flyOpacity,
  };
}
