import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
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
afterEach(cleanup);

it("켜지면 실행 인자로 받은 파일이 편집기와 미리보기에 나온다", async () => {
  render(<App />);
  await waitFor(() => expect(screen.getByRole("heading", { name: "제목" })).toBeTruthy());
  expect(document.querySelector(".cm-content")?.textContent).toContain("# 제목");
  expect(document.title).toBe("beeMdEditor - a.md");
  expect(invoke).toHaveBeenCalledWith("set_unsaved", { unsaved: false });
  expect(invoke).not.toHaveBeenCalledWith("set_unsaved", { unsaved: true });
});
