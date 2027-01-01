import { IS_ANDROID } from "./platform";

export type ViewMode = "both" | "editor" | "preview";

const STORAGE_KEY = "viewMode";

/** 지난번 보기. 처음이면 편집기와 미리보기를 함께 보여준다. 폰은 좁아서 편집기만 보여준다. */
export function loadViewMode(): ViewMode {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "editor" || saved === "both") return saved;
  return IS_ANDROID ? "editor" : "both";
}

/** 미리보기만은 기억하지 않는다. 새 창이 글을 쓸 수 없는 빈 화면으로 열리기 때문이다. */
export function saveViewMode(view: ViewMode): void {
  if (view !== "preview") localStorage.setItem(STORAGE_KEY, view);
}
