import type { Chapter } from "../../studio/types";
import { dramLesson } from "./Dram";
import { sramLesson } from "./Sram";
import { senseLesson } from "./Sense";
import { arrayLesson, romLesson, flashLesson } from "./Array";
export { oneBit } from "./OneBit";
import { padLesson, ttlLesson } from "./Pad";
import { busLesson, bounceLesson } from "./Bus";
import { clockLesson, latchLesson } from "./Clock";
export const ioChapter: Chapter = {
  code: "13",
  title: "时钟与 I/O",
  subtitle: "Clock & I/O Lab",
  lessons: [
    padLesson,
    ttlLesson,
    busLesson,
    bounceLesson,
    clockLesson,
    latchLesson,
  ],
};
export const memoryChapter: Chapter = {
  code: "10",
  title: "存储器",
  subtitle: "Memory Lab",
  lessons: [
    dramLesson,
    senseLesson,
    sramLesson,
    arrayLesson,
    romLesson,
    flashLesson,
  ],
};
