import { isDirty, type DocumentState } from "./documentState";

const STORAGE_KEY = "draft";

/**
 * 저장 안 한 글의 임시 보관. Android는 다른 앱을 쓰는 동안 이 앱을 묻지 않고 끌 수 있다.
 * 저장했거나 버린 글은 지운다.
 */
export function keepDraft(doc: DocumentState): void {
  try {
    if (isDirty(doc)) localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 보관 한도(약 5MB)를 넘는 글. 지난 보관이 남아 있으면 옛 글이 되살아나므로 지운다.
    localStorage.removeItem(STORAGE_KEY);
  }
}

export function clearDraft(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function loadDraft(): DocumentState | null {
  try {
    const draft = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as DocumentState | null;
    return typeof draft?.text === "string" && typeof draft.savedText === "string" ? draft : null;
  } catch {
    return null;
  }
}
