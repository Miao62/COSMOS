import { clamp, type Device, type Point } from "./physics";
/** Qualitative cross-section geometry in drawing units, independent of the DC solver. */
export function channelProfile(p: Device, o: Point, length: number) {
  const sourceDepth = clamp(30 * o.overdrive, 0, 29);
  const taper = o.overdrive > 0 ? clamp(p.drain / o.overdrive, 0, 1) : 0;
  const drainDepth = sourceDepth * (1 - taper);
  const excess = Math.max(0, p.drain - o.overdrive);
  const shortening =
    o.region === "saturation" && p.clm
      ? length * clamp(1 - 1 / (1 + 2.9 * p.lambda * excess), 0, 0.32)
      : 0;
  const meanDepth = (sourceDepth + drainDepth) / 2;
  return { sourceDepth, drainDepth, meanDepth, shortening };
}
