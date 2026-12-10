import { setTheme } from "@tauri-apps/api/app";
import { useSyncExternalStore } from "react";

const STORAGE_KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

/** 지난번에 고른 테마를 되살린다. 고른 적이 없으면 Windows 설정을 따른다. */
export async function restoreTheme(): Promise<void> {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "dark" || saved === "light") await setTheme(saved);
}

/** 열린 모든 창의 제목줄과 화면이 함께 바뀐다. 색은 App.css의 prefers-color-scheme이 정한다. */
export async function toggleTheme(dark: boolean): Promise<void> {
  const next = dark ? "light" : "dark";
  localStorage.setItem(STORAGE_KEY, next);
  await setTheme(next);
}

export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, () => matchMedia(DARK_QUERY).matches);
}

function subscribe(onChange: () => void): () => void {
  const query = matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
