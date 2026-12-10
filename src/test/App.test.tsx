import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import App from "../App";

const invoke = vi.hoisted(() =>
  vi.fn(async (command: string): Promise<unknown> => {
    if (command === "take_startup_file") return "C:\\docs\\a.md";
    if (command === "read_text_file") return { text: "# 제목\r\n", bom: false, version: "v1" };
  }),
);
vi.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (path: string) => path }));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({ onDragDropEvent: async () => () => {} }),
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    setTitle: async (title: string) => {
      document.title = title;
    },
    onCloseRequested: async () => () => {},
  }),
}));

beforeAll(() => {
  // jsdom에는 화면 크기와 관련된 기능이 없다.
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("켜지면 실행 인자로 받은 파일이 편집기와 미리보기에 나온다", async () => {
  render(<App />);
  await waitFor(() => expect(screen.getByRole("heading", { name: "제목" })).toBeTruthy());
  expect(document.querySelector(".cm-content")?.textContent).toContain("# 제목");
  expect(document.title).toBe("beeMdEditor - a.md");
  expect(invoke).toHaveBeenCalledWith("set_unsaved", { unsaved: false });
  expect(invoke).not.toHaveBeenCalledWith("set_unsaved", { unsaved: true });
});

describe("보기", () => {
  const press = (code: string) => fireEvent.keyDown(window, { code, ctrlKey: true });
  const pane = (label: string) => document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
  const shown = () => ["원본", "미리보기"].filter((label) => !pane(label).hidden);
  const typed = () => document.querySelector(".cm-content")!;

  async function start() {
    render(<App />);
    await waitFor(() => expect(document.querySelector(".preview h1")).toBeTruthy());
  }

  it("단축키로 바꾸고, 편집기는 숨겨도 그대로 남아 있다", async () => {
    await start();
    const editor = typed();
    expect(shown()).toEqual(["원본", "미리보기"]);

    press("Digit3");
    expect(shown()).toEqual(["미리보기"]);
    expect(document.activeElement).toBe(document.querySelector(".preview"));

    press("Digit2");
    expect(shown()).toEqual(["원본"]);
    expect(typed()).toBe(editor);
    expect(document.activeElement).toBe(editor);

    press("Digit1");
    expect(shown()).toEqual(["원본", "미리보기"]);
  });

  it("미리보기만 볼 때 찾기를 누르면 편집기도 보여준다", async () => {
    await start();
    press("Digit3");
    press("KeyF");
    expect(shown()).toEqual(["원본", "미리보기"]);
    expect(document.querySelector(".cm-search")).toBeTruthy();
  });

  it("다음 창은 지난번 보기로 열리지만, 글을 쓸 수 없는 미리보기만은 기억하지 않는다", async () => {
    await start();
    press("Digit2");
    press("Digit3");
    cleanup();
    await start();
    expect(shown()).toEqual(["원본"]);
  });
});
