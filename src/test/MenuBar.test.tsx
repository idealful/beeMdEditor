import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MenuBar } from "../MenuBar";

afterEach(cleanup);

function setup(dark = false) {
  const onAction = vi.fn();
  const onToggleTheme = vi.fn();
  render(
    <>
      <MenuBar dark={dark} onAction={onAction} onToggleTheme={onToggleTheme} />
      <textarea aria-label="편집기" />
    </>,
  );
  return { onAction, onToggleTheme };
}

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "파일" }));
const isOpen = () => screen.queryByRole("menu") !== null;

describe("MenuBar", () => {
  it("파일을 누르면 항목과 단축키가 순서대로 나온다", () => {
    setup();
    expect(isOpen()).toBe(false);
    openMenu();
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(items.map((item) => [...item.children].map((part) => part.textContent))).toEqual([
      ["새 창", "Ctrl+N"],
      ["열기...", "Ctrl+O"],
      ["저장", "Ctrl+S"],
      ["다른 이름으로 저장...", "Ctrl+Shift+S"],
      ["창 닫기", "Ctrl+W"],
    ]);
  });

  it.each([
    [/^새 창/, "newWindow"],
    [/^열기/, "open"],
    [/^저장/, "save"],
    [/^다른 이름으로 저장/, "saveAs"],
    [/^창 닫기/, "close"],
  ] as const)("%s 항목을 누르면 실행하고 메뉴를 닫는다", (name, action) => {
    const { onAction } = setup();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith(action);
    expect(isOpen()).toBe(false);
  });

  it("다시 누르거나, 바깥을 누르거나, 다른 앱으로 가면 닫힌다", () => {
    setup();
    openMenu();
    openMenu();
    expect(isOpen()).toBe(false);
    openMenu();
    fireEvent.pointerDown(document.body);
    expect(isOpen()).toBe(false);
    openMenu();
    fireEvent.blur(window);
    expect(isOpen()).toBe(false);
  });

  it("방향키로 항목을 옮겨 다니고, Esc를 누르면 편집기로 돌아간다", () => {
    setup();
    const editor = screen.getByLabelText("편집기");
    editor.focus();
    openMenu();
    const items = screen.getAllByRole("menuitem");
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    press("ArrowDown");
    expect(document.activeElement).toBe(items[0]);
    press("ArrowDown");
    expect(document.activeElement).toBe(items[1]);
    press("ArrowUp");
    press("ArrowUp");
    expect(document.activeElement).toBe(items.at(-1));
    press("Escape");
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(editor);
  });

  it.each([
    ["설정", "스타일...", "style"],
    ["도움말", "beeMdEditor 정보", "about"],
  ] as const)("%s 메뉴에 %s이(가) 있다", (menu, item, action) => {
    const { onAction } = setup();
    fireEvent.click(screen.getByRole("button", { name: menu }));
    fireEvent.click(screen.getByRole("menuitem", { name: item }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith(action);
  });

  it("메뉴가 열려 있으면 옆 메뉴로 마우스나 방향키로 옮겨 간다", () => {
    setup();
    const opened = () => screen.queryByRole("menu")?.getAttribute("aria-label");
    const settings = screen.getByRole("button", { name: "설정" });
    fireEvent.pointerEnter(settings);
    expect(opened()).toBeUndefined();
    openMenu();
    fireEvent.pointerEnter(settings);
    expect(opened()).toBe("설정");
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(opened()).toBe("도움말");
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(opened()).toBe("파일");
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(opened()).toBe("도움말");
  });

  it("파일 버튼에서 Enter를 누르면 열렸다 닫힌다", () => {
    setup();
    const button = screen.getByRole("button", { name: "파일" });
    button.focus();
    // 브라우저는 버튼에서 Enter를 누르면 keydown 다음에 click을 보낸다.
    const pressEnter = () => {
      if (fireEvent.keyDown(button, { key: "Enter" })) fireEvent.click(button);
    };
    pressEnter();
    expect(isOpen()).toBe(true);
    pressEnter();
    expect(isOpen()).toBe(false);
  });

  it("메뉴가 열린 채 글을 치면 메뉴만 닫히고 입력은 막지 않는다", () => {
    setup();
    openMenu();
    const notPrevented = fireEvent.keyDown(screen.getByLabelText("편집기"), { key: "a" });
    expect(isOpen()).toBe(false);
    expect(notPrevented).toBe(true);
  });

  it("테마 버튼은 누르면 바뀔 모드를 보여준다", () => {
    const { onToggleTheme } = setup(false);
    fireEvent.click(screen.getByRole("button", { name: "다크 모드" }));
    expect(onToggleTheme).toHaveBeenCalledOnce();
    cleanup();
    setup(true);
    expect(screen.getByRole("button", { name: "라이트 모드" })).toBeTruthy();
  });
});
