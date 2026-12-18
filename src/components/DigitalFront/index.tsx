import type { Chapter } from "../../studio/types";
import { waveform, energy } from "./switching";
import { sizes, ring, buffer } from "./design";
import { wire } from "./wire";
export { deviceChapter } from "./device";
export { inverterChapter } from "./inverter";
export const switchingChapter: Chapter = {
  code: "06",
  title: "开关与互连",
  subtitle: "Switching & RC",
  lessons: [waveform, sizes, energy, wire, buffer, ring],
};
