import {
  SPLASH_PORTAL_HANDOFF_MS,
  SPLASH_TOTAL_MS,
  sampleCosmosSplash,
  type PortalOrigin,
} from "./motion";

// A single prepainted square holds the aperture. Four flat shutters extend
// its opaque edge out to the viewport even when the O is only a few pixels wide.
// 4% bleed around the circle prevents seams between independently rounded layers.
export function animatePortal(
  portal: HTMLElement,
  stage: HTMLElement,
  heading: HTMLElement,
  options: HTMLElement,
  letter: HTMLElement,
  origin: PortalOrigin,
  width: number,
  height: number,
  start: number,
) {
  const { ox, oy } = origin;
  const [left, right, top, bottom, plate, veil, halo, glyph, inner, outer] =
    Array.from(portal.children);
  portal.style.setProperty("--ox", ox + "px");
  portal.style.setProperty("--oy", oy + "px");
  const delay = SPLASH_PORTAL_HANDOFF_MS - 120;
  const duration = SPLASH_TOTAL_MS - delay;
  const count = Math.ceil(duration / 8);
  const frames = Array.from({ length: count + 1 }, (_, i) =>
    sampleCosmosSplash(delay + (duration * i) / count, width, height, origin),
  );
  type Frame = (typeof frames)[number];
  function play(el: Element, sample: (f: Frame) => Keyframe) {
    const animation = el.animate(frames.map(sample), {
      duration,
      delay,
      fill: "both",
    });
    animation.startTime = start;
    return animation;
  }
  function scale(f: Frame, radius: number, limit = Infinity) {
    // Cap invisible layers to avoid reserving textures for an offscreen glow.
    return (
      "scale(" +
      Math.min(limit, f.portalRx) / radius +
      "," +
      Math.min(limit, f.portalRy) / radius +
      ")"
    );
  }
  // Crossfade between fixed-resolution strokes. The browser can interpolate
  // the transforms on its compositor timeline, independent of React and rAF.
  const fade = (x: number, a: number, b: number) =>
    Math.min(1, Math.max(0, (x - a) / (b - a)));
  const layers = [
    play(left, (f) => ({
      transform: "translateX(" + (ox - width - 1.02 * f.portalRx) + "px)",
    })),
    play(right, (f) => ({
      transform: "translateX(" + (ox + 1.02 * f.portalRx) + "px)",
    })),
    play(top, (f) => ({
      transform: "translateY(" + (oy - height - 1.02 * f.portalRy) + "px)",
    })),
    play(bottom, (f) => ({
      transform: "translateY(" + (oy + 1.02 * f.portalRy) + "px)",
    })),
    play(plate, (f) => ({ transform: scale(f, 512 * 0.96) })),
    play(veil, (f) => ({ opacity: 1 - f.portalOpenFrac })),
    play(halo, (f) => ({
      transform: scale(f, 16, 380),
      opacity: f.haloOpacity,
    })),
    play(glyph, (f) => ({
      transform: scale(f, 12, 40),
      opacity:
        Math.max(f.portalGlyphOpacity, f.rimOpacity) *
        (1 - fade(f.portalRx, 13, 27)),
    })),
    play(inner, (f) => ({
      transform: scale(f, 74, 230),
      opacity:
        f.rimOpacity *
        fade(f.portalRx, 13, 27) *
        (1 - fade(f.portalRx, 85, 160)),
    })),
    play(outer, (f) => ({
      transform: scale(f, 360),
      opacity: f.rimOpacity * fade(f.portalRx, 85, 160),
    })),
    play(options, (f) => ({
      opacity: f.optionsOpacity,
      visibility: f.optionsOpacity > 0.005 ? "visible" : "hidden",
    })),
    play(letter, (f) => ({ opacity: f.domOOpacity })),
    play(heading, (f) => ({
      opacity: f.headerOpacity * f.flyOpacity,
      transform: "translateY(" + (-24 * (f.flyScale - 1)) / 0.68 + "px)",
    })),
    play(stage, (f) => ({
      opacity: f.flyOpacity,
      transform: "scale(" + f.flyScale + ")",
    })),
  ];
  return () => layers.forEach((a) => a.cancel());
}
