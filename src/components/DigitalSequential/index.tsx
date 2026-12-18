import type { Chapter, Lesson, Params } from "../../studio/types";
import { ps, fF, ns } from "../../digital/sequential/time";
import { compareLesson } from "./Compare";
import { ffGuideLesson, dynGuideLesson } from "./Principles";
import { srLesson, schmittLesson } from "./Logic";
import { bistable } from "./Bistable";
import { latchLesson } from "./Latch";
import {
  timingLesson,
  sampleLesson,
  borrowLesson,
  gatingLesson,
} from "./Timing";
import { registerLesson } from "./Register";
import { cascadeLesson, dominoLesson, npLesson } from "./Cascade";
import { peLesson, sharingLesson, keeperLesson } from "./Nand";
import { dynamicPass, holdLesson, bootLesson } from "./Pass";

/** The two starting snapshots always remain editable, just like the user's own A/B. */
function pair(lesson: Lesson, b: Params, a: Params = {}): Lesson {
  return { ...lesson, presets: [a, b] };
}

export const sequentialChapter: Chapter = {
  code: "08",
  title: "时序逻辑",
  subtitle: "Sequential & Timing",
  lessons: [
    bistable,
    pair(srLesson, { s: 0, r: 0, q0: 1 }),
    pair(latchLesson(false), { rc: 1, delay: 20 * ps }),
    pair(latchLesson(true), { overlap: 80 * ps }),
    pair(schmittLesson, { mode: 1 }),
    pair(timingLesson, { buffer: 1, period: 1020 * ps }),
    pair(sampleLesson, { data: 940 * ps }),
    pair(borrowLesson, { arrival: 990 * ps }),
    pair(gatingLesson, { en: 700 * ps }),
    pair(ffGuideLesson, { width: 30 * ps }),
  ],
};
export const dynamicChapter: Chapter = {
  code: "09",
  title: "动态逻辑",
  subtitle: "Dynamic Logic",
  lessons: [
    pair(dynamicPass, { body: 1 }),
    pair(holdLesson, { x0: 0.72 }),
    pair(bootLesson, { cboot: 10 * fF }),
    pair(registerLesson, { delta: -0.05, glitch: 1 }),
    pair(peLesson, { cu: 5 * fF }),
    pair(cascadeLesson, { restore: 1 }),
    pair(sharingLesson, {
      keeper: 1,
      internal: 1,
      disturbX: 0.1,
      duration: 2 * ns,
    }),
    pair(keeperLesson, { rk: 3000 }),
    pair(dominoLesson, { evaluate: 110 * ps }),
    pair(npLesson, { lag: 260 * ps }),
    pair(compareLesson, { fixed: 0 }),
    pair(dynGuideLesson, { kind: 2 }),
  ],
};
