import type { Chapter } from "../../studio/types";
import {
  loopLesson,
  factorsLesson,
  singleLesson,
  millerLesson,
  optimizeLesson,
} from "./Lessons";
import { bufferLesson } from "./Buffer";
import { loadLesson } from "./Load";
import "./stability.css";

export const stabilityChapter: Chapter = {
  domain: "analog",
  code: "10",
  title: "稳定性与补偿",
  subtitle: "STABILITY LAB",
  lessons: [
    loopLesson,
    factorsLesson,
    singleLesson,
    millerLesson,
    bufferLesson,
    loadLesson,
    optimizeLesson,
  ],
};
