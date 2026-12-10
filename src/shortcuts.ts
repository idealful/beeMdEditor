export type AppAction =
  | "newWindow"
  | "open"
  | "save"
  | "saveAs"
  | "close"
  | "find"
  | "replace"
  | "gotoLine"
  | "viewBoth"
  | "viewEditor"
  | "viewPreview"
  | "style"
  | "about";

const ctrlActions = new Map<string, AppAction>([
  ["KeyN", "newWindow"],
  ["KeyO", "open"],
  ["KeyS", "save"],
  ["KeyW", "close"],
  ["KeyF", "find"],
  ["KeyH", "replace"],
  ["KeyG", "gotoLine"],
  ["Digit1", "viewBoth"],
  ["Digit2", "viewEditor"],
  ["Digit3", "viewPreview"],
]);

/**
 * 앱 단축키를 찾는다. 글자(key)가 아니라 물리 키(code)로 판별한다.
 * 한글 입력 상태에서는 Ctrl+S의 key가 "ㄴ"으로 올 수 있다.
 */
export function shortcutAction(event: {
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): AppAction | null {
  if (!event.ctrlKey || event.altKey) return null;
  if (event.shiftKey) return event.code === "KeyS" ? "saveAs" : null;
  return ctrlActions.get(event.code) ?? null;
}
