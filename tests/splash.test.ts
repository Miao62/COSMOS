import { describe, expect, it } from "vitest";
import {
  SPLASH_BAR_IN_END_MS,
  SPLASH_PORTAL_HANDOFF_MS,
  SPLASH_PORTAL_LAUNCH_MS,
  SPLASH_REST_EXIT_END_MS,
  SPLASH_REST_EXIT_START_MS,
  SPLASH_TOTAL_MS,
  maxCornerDistance,
  sampleCosmosSplash,
  type PortalOrigin,
} from "../src/components/Splash/motion";

const origin: PortalOrigin = {
  ox: 644,
  oy: 412,
  rx0: 6.2,
  ry0: 7.4,
  stroke0: 1.9,
};

describe("COSMOS FLOW horizontal bars & GPU O-aperture splash timeline", () => {
  it("illuminates F, L, O, W cleanly in place before dissolving non-FLOW letters", () => {
    const midLit = sampleCosmosSplash(2150, 1280, 800, origin);
    expect(midLit.mottoOpacity).toBeGreaterThan(0.95);
    expect(midLit.restOpacity).toBe(1);
    expect(midLit.barOpacity).toBe(0);
    expect(midLit.flowGlow[0]).toBeGreaterThan(midLit.flowGlow[3]);
    expect(midLit.flowGlow[0]).toBeGreaterThan(0.9);
    expect(midLit.portalOpenFrac).toBe(0);
    expect(midLit.flyScale).toBe(1);
  });

  it("dissolves suffix letters, draws symmetrical luminous horizontal bars, and holds FLOW steady before O launches", () => {
    const startDissolve = sampleCosmosSplash(
      SPLASH_REST_EXIT_START_MS,
      1280,
      800,
      origin,
    );
    expect(startDissolve.restOpacity).toBe(1);

    const hold = sampleCosmosSplash(
      Math.max(SPLASH_REST_EXIT_END_MS, SPLASH_BAR_IN_END_MS) + 140,
      1280,
      800,
      origin,
    );
    expect(hold.restOpacity).toBe(0);
    expect(hold.headerOpacity).toBe(1);
    expect(hold.barReveal).toBe(1);
    expect(hold.barOpacity).toBe(1);
    expect(hold.portalOpenFrac).toBe(0);
    expect(hold.flyScale).toBe(1);
    expect(hold.flyOpacity).toBe(1);
  });

  it("hands off DOM O smoothly into a live transparent cutout aperture that clears all 4 corners while pushing FLOW outward", () => {
    const handoffMid = sampleCosmosSplash(
      (SPLASH_PORTAL_HANDOFF_MS + SPLASH_PORTAL_LAUNCH_MS) / 2,
      1280,
      800,
      origin,
    );
    expect(handoffMid.portalGlyphOpacity).toBeGreaterThan(0.2);
    expect(handoffMid.portalRx).toBeLessThan(origin.rx0);
    expect(handoffMid.portalOpenFrac).toBe(0);

    const midExpand = sampleCosmosSplash(
      SPLASH_PORTAL_LAUNCH_MS + 240,
      1280,
      800,
      origin,
    );
    expect(midExpand.portalOpenFrac).toBe(1);
    expect(midExpand.domOOpacity).toBe(0);
    expect(midExpand.rimOpacity).toBeGreaterThan(0.5);
    expect(midExpand.flyScale).toBeGreaterThan(1.2);
    expect(midExpand.flyOpacity).toBeLessThan(0.5);

    const end = sampleCosmosSplash(SPLASH_TOTAL_MS, 1280, 800, origin);
    const corner = maxCornerDistance(origin.ox, origin.oy, 1280, 800);
    expect(end.portalRx).toBeGreaterThan(corner);
    expect(end.portalRy).toBeGreaterThan(corner);
    expect(end.scrimOpacity).toBe(0);
    expect(end.rimOpacity).toBe(0);
    expect(end.flyOpacity).toBe(0);
  });
});

it("spreads O growth over the whole zoom and clears small and large screens", () => {
  for (const [w, h] of [
    [940, 620],
    [1380, 860],
    [1920, 1080],
    [3840, 2160],
  ]) {
    const center = { ...origin, ox: w * 0.47, oy: h * 0.55 };
    const extent = maxCornerDistance(center.ox, center.oy, w, h);
    const at = (t: number) =>
      sampleCosmosSplash(SPLASH_PORTAL_LAUNCH_MS + t, w, h, center);
    let last = at(0);
    for (let ms = 10; ms <= 690; ms += 10) {
      const now = at(ms);
      expect(now.portalRx).toBeGreaterThan(last.portalRx);
      expect(now.portalRy).toBeGreaterThan(last.portalRy);
      expect((now.portalRx - last.portalRx) / extent).toBeLessThan(0.03);
      last = now;
    }
    expect(at(345).portalRx).toBeGreaterThan(extent * 0.35);
    expect(last.portalRx).toBeGreaterThan(extent);
    expect(last.optionsOpacity).toBe(0);
  }
});
