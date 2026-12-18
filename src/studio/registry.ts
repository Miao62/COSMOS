import type { Chapter, Lesson } from "./types";
import type { WorkspaceId } from "../workspaces";
// Eager modules are bundled into the same offline HTML. Keep routing independent
// of the order in which chapter files are discovered.
const modules = import.meta.glob<Record<string, unknown>>(
  ["../components/Digital*/index.tsx", "../components/Analog*/index.tsx"],
  { eager: true },
);
const units = Object.assign({}, ...Object.values(modules)) as Record<
  string,
  unknown
>;
const combine = (names: string[]) =>
  names.map((n) => units[n] as Lesson).filter(Boolean);
const amp = units.opAmpChapter as Chapter | undefined;
const chain = units.chainLesson as Lesson | undefined;
export const chapters: Partial<Record<WorkspaceId, Chapter>> = {
  "digital-device": units.deviceChapter as Chapter,
  "inverter-lab": units.inverterChapter as Chapter,
  "switching-lab": units.switchingChapter as Chapter,
  "gate-lab": units.gateChapter as Chapter,
  "sequential-lab": units.sequentialChapter as Chapter,
  "dynamic-lab": units.dynamicChapter as Chapter,
  "memory-lab": units.memoryChapter as Chapter,
  "io-lab": units.ioChapter as Chapter,
  "method-lab": units.methodChapter as Chapter,
  "digital-project": {
    code: "Σ",
    title: "路径综合实验",
    subtitle: "Design Studio",
    lessons: combine(["pathLesson", "oneBit", "logicTour"]),
  },
  "op-amp-lab": chain
    ? {
        domain: "analog",
        code: "09",
        title: "运放设计",
        subtitle: "Op-Amp Lab",
        ...amp,
        lessons: [...(amp?.lessons ?? []), chain],
      }
    : amp,
  "stability-lab": units.stabilityChapter as Chapter,
  "reference-lab": units.referenceChapter as Chapter,
};
export const lessons = Object.entries(chapters).flatMap(([id, c]) =>
  (c?.lessons ?? []).map((l) => ({
    workspace: id as WorkspaceId,
    lesson: l,
    chapter: c!,
  })),
);
export const byLesson = (id: string) => lessons.find((e) => e.lesson.id === id);
