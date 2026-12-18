import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface CosmosDesktopAPI {
  platform: string;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  isMaximized: () => Promise<boolean>;
  close: () => Promise<void>;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
}

declare global {
  interface Window {
    cosmosDesktop?: CosmosDesktopAPI;
  }
}

export function isElectron(): boolean {
  return typeof window !== "undefined" && Boolean(window.cosmosDesktop);
}

export function isDesktopApp(): boolean {
  return isElectron() || isTauri();
}

export async function minimizeWindow(): Promise<void> {
  if (window.cosmosDesktop) {
    await window.cosmosDesktop.minimize();
    return;
  }
  if (isTauri()) {
    await getCurrentWindow().minimize();
  }
}

export async function toggleMaximizeWindow(): Promise<boolean> {
  if (window.cosmosDesktop) {
    return window.cosmosDesktop.toggleMaximize();
  }
  if (isTauri()) {
    const w = getCurrentWindow();
    await w.toggleMaximize();
    return w.isMaximized();
  }
  return false;
}

export async function closeWindow(): Promise<void> {
  if (window.cosmosDesktop) {
    await window.cosmosDesktop.close();
    return;
  }
  if (isTauri()) {
    await getCurrentWindow().close();
  }
}

export async function getMaximizedState(): Promise<boolean> {
  if (window.cosmosDesktop) {
    return window.cosmosDesktop.isMaximized();
  }
  if (isTauri()) {
    return getCurrentWindow().isMaximized();
  }
  return false;
}

export function subscribeMaximize(
  cb: (maximized: boolean) => void,
): () => void {
  if (window.cosmosDesktop) {
    return window.cosmosDesktop.onMaximizeChange(cb);
  }
  return () => {};
}
