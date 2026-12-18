import type { Chapter } from "../../studio/types";
import { specLesson } from "./Spec";
import { otaLesson } from "./Ota";
import { telescopeLesson } from "./Telescope";
import { compareLesson } from "./Compare";
import { boostLesson } from "./Boost";
import { cmfbLesson } from "./Cmfb";
import { slewLesson } from "./Slew";
import { errorLesson } from "./Error";

export const opAmpChapter: Chapter = {
  domain: "analog",
  code: "09",
  title: "运放设计",
  subtitle: "Op-Amp Lab",
  lessons: [
    specLesson,
    otaLesson,
    telescopeLesson,
    compareLesson,
    boostLesson,
    cmfbLesson,
    slewLesson,
    errorLesson,
  ],
};
