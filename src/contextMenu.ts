/**
 * 기본 우클릭 메뉴를 띄워도 되는 곳인지 본다.
 * 글을 입력하는 곳의 메뉴는 잘라내기/복사/붙여넣기뿐이지만, 다른 곳의 메뉴에는 "새로 고침"이 있다.
 */
export function hasSafeContextMenu(target: Element): boolean {
  if (target instanceof HTMLInputElement) return target.type === "text";
  return target.closest("[contenteditable]")?.getAttribute("contenteditable") === "true";
}
