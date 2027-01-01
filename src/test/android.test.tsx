import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import App from "../App";
import { isDirty, newDocument } from "../file/documentState";
import { keepDraft, loadDraft } from "../file/draft";

const URI = "content://docs/document/12#%EA%B8%80%20%231.md";
const state = vi.hoisted(() => ({
  startup: null as string | null,
  answer: "취소",
  back: () => {},
  opened: () => {},
}));
const exit = vi.hoisted(() => vi.fn(async () => {}));
const invoke = vi.hoisted(() => vi.fn());

vi.mock("../platform", () => ({ IS_ANDROID: true }));
vi.mock("@tauri-apps/api/core", () => ({ invoke, convertFileSrc: (path: string) => path }));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (_name: string, handler: () => void) => {
    state.opened = handler;
    return () => {};
  },
}));
vi.mock("@tauri-apps/api/app", () => ({
  exit,
  setTheme: vi.fn(),
  onBackButtonPress: async (handler: () => void) => {
    state.back = handler;
    return { unregister: async () => {} };
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  message: async () => state.answer,
  open: () => Promise.reject("Android에서는 쓰지 않는다"),
  save: () => Promise.reject("Android에서는 쓰지 않는다"),
}));

beforeAll(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
});
beforeEach(() => {
  state.startup = null;
  state.answer = "취소";
  exit.mockClear();
  invoke.mockReset().mockImplementation(async (command: string) => {
    if (command === "take_startup_file") {
      const path = state.startup;
      state.startup = null;
      return path;
    }
    if (command === "read_text_file") return { text: "# 제목\n", bom: false, version: "v1" };
    if (command === "pick_open_path" || command === "pick_save_path") return URI;
    if (command === "file_version") return "v1";
    if (command === "write_text_file") return "v2";
    throw new Error(`Android에 없는 명령: ${command}`);
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

const title = () => document.querySelector(".document-title")!.textContent;
const text = () => document.querySelector(".cm-content")!.textContent;
const unsaved = { ...newDocument(), path: URI, savedText: "옛 글", text: "쓰던 글", version: "v1" };

function pick(name: string) {
  fireEvent.click(screen.getByRole("button", { name: "파일" }));
  fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name }));
}

it("다른 앱이 넘긴 파일을 열고 이름을 메뉴 막대에 보여준다", async () => {
  state.startup = URI;
  render(<App />);
  await waitFor(() => expect(title()).toBe("글 #1.md"));
  expect(text()).toContain("# 제목");
});

it("켜져 있을 때 넘어온 파일도 연다", async () => {
  render(<App />);
  expect(title()).toBe("제목 없음");
  state.startup = URI;
  state.opened();
  await waitFor(() => expect(title()).toBe("글 #1.md"));
});

it("꺼지기 전에 쓰던 글을 되살리고, 원래 파일에 저장하면 보관한 글을 지운다", async () => {
  keepDraft(unsaved);
  render(<App />);
  await waitFor(() => expect(title()).toBe("글 #1.md ●"));
  expect(text()).toBe("쓰던 글");

  pick("저장");
  await waitFor(() => expect(title()).toBe("글 #1.md"));
  expect(invoke).toHaveBeenCalledWith("write_text_file", {
    path: URI,
    contents: "쓰던 글",
    bom: false,
  });
  await waitFor(() => expect(loadDraft()).toBeNull());
});

it("되살린 글이 있으면, 넘어온 파일을 열기 전에 묻는다", async () => {
  keepDraft(unsaved);
  state.startup = URI;
  render(<App />);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("take_startup_file"));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(text()).toBe("쓰던 글");
  expect(invoke).not.toHaveBeenCalledWith("read_text_file", expect.anything());
});

it("뒤로 가기: 취소하면 남고, 버리면 보관한 글까지 지우고 닫는다", async () => {
  keepDraft(unsaved);
  render(<App />);
  await waitFor(() => expect(text()).toBe("쓰던 글"));
  state.back();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(exit).not.toHaveBeenCalled();

  state.answer = "저장 안 함";
  state.back();
  await waitFor(() => expect(exit).toHaveBeenCalledOnce());
  // 앱이 닫히면서 화면이 숨겨진다.
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
  Reflect.deleteProperty(document, "visibilityState");
  expect(loadDraft()).toBeNull();
});

it("새 문서는 이 화면을 비우고, 새 창 명령을 부르지 않는다", async () => {
  state.startup = URI;
  render(<App />);
  await waitFor(() => expect(title()).toBe("글 #1.md"));
  pick("새 문서");
  await waitFor(() => expect(title()).toBe("제목 없음"));
  expect(text()).toBe("");
});

it("저장할 이름은 주소가 아니라 파일 이름으로 묻는다", async () => {
  state.startup = URI;
  render(<App />);
  await waitFor(() => expect(title()).toBe("글 #1.md"));
  pick("다른 이름으로 저장...");
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("pick_save_path", { name: "글 #1.md" }));
});

it("손가락으로 다른 메뉴를 누르면 그 메뉴가 열린다", () => {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "파일" }));
  const view = screen.getByRole("button", { name: "보기" });
  fireEvent.pointerEnter(view, { pointerType: "touch" });
  fireEvent.click(view);
  expect(screen.getByRole("menu", { name: "보기" })).toBeTruthy();
});

it("보관한 글이 깨졌으면 무시한다", () => {
  localStorage.setItem("draft", "{깨짐");
  expect(loadDraft()).toBeNull();
  keepDraft({ ...unsaved, text: "옛 글" });
  expect(localStorage.getItem("draft")).toBeNull();
  expect(isDirty(unsaved)).toBe(true);
});
