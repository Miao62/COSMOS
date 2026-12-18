import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { WorkspaceId } from "./workspaces";
export type CourseRequest = { workspace: WorkspaceId; lesson: string };
export const CourseJump = createContext<CourseRequest | null>(null);
// One user request selects an existing lesson exactly once. It is distinct from
// a handoff, so revisiting a topic never reloads presets or edits the design.
export function useCourseJump(
  workspace: WorkspaceId,
  go: (lesson: string) => void,
) {
  const request = useContext(CourseJump);
  const handled = useRef<CourseRequest | null>(null);
  const destination =
    request?.workspace === workspace && request !== handled.current
      ? request.lesson
      : undefined;
  useLayoutEffect(() => {
    handled.current = request;
    if (destination) go(destination);
  }, [request]);
  return destination;
}
