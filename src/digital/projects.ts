import type { Project } from "../core/types";
import { preset } from "../core/presets";
const captured: Project[] = [];
export function capture(project: Project) {
  captured.push(structuredClone(project));
  return captured.length;
}
export function loadProject(id: number) {
  if (id > 0 && captured[id - 1]) return captured[id - 1];
  return preset(4);
}
