import type { Chapter } from "../../studio/types";
import { gateNet } from "./gate";
import "./logic.css";
import { passLesson, mux, styles } from "./Transmission";
import { nand, effort } from "./Effort";
export const gateChapter: Chapter = {
  code: "07",
  title: "组合逻辑",
  subtitle: "Gates & Transmission",
  lessons: [gateNet, nand, effort, passLesson, mux, styles],
};

export { pathLesson } from "./Path";
export { logicTour } from "./Method";

import { chart, sticks, route, methodology } from "./Method";
import { lutLesson, array } from "./Lut";
export const methodChapter: Chapter = {
  code: "16",
  title: "设计方法",
  subtitle: "VLSI Methodology",
  lessons: [chart, sticks, route, lutLesson, array, methodology],
};
