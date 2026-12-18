import type { Params } from "./frequency";
export const snapshots: Record<string, Params> = {};
export function publish(lab: string, p: Params) {
  snapshots[lab] = p;
}
