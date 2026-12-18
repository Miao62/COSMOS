import type { Chapter } from "../../studio/types";
import { supplyLesson, selfLesson, startLesson, gmLesson } from "./Bias";
import { ptatLesson, bandLesson, lowLesson, errorLesson } from "./Band";
import { loadLesson, noiseLesson } from "./Dynamic";
import { precisionLesson } from "./Precision";
import { linkLesson } from "./Link";
export const referenceChapter: Chapter = {
  domain: "analog",
  code: "12",
  title: "偏置与带隙基准",
  subtitle: "Reference Lab",
  lessons: [
    supplyLesson,
    selfLesson,
    startLesson,
    gmLesson,
    ptatLesson,
    bandLesson,
    lowLesson,
    errorLesson,
    loadLesson,
    noiseLesson,
    precisionLesson,
    linkLesson,
  ],
};
