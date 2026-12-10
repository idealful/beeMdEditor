import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AboutDialog } from "../AboutDialog";
import { DEFAULT_STYLE, type EditorStyle } from "../editor/editorStyle";
import { StyleDialog } from "../editor/StyleDialog";

const invoke = vi.hoisted(() => vi.fn());
const openUrl = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));
vi.mock("virtual:third-party-licenses", () => ({
  default: {
    packages: [
      { name: "react", version: "19.3.1", license: "MIT", url: "https://npm/react", text: 1 },
      { name: "tao", version: "0.38.0", license: "Apache-2.0", url: "https://crates/tao", text: 0 },
    ],
    texts: ["아파치 원문", "MIT 원문"],
  },
}));

beforeAll(() => {
  // jsdom에는 대화상자를 띄우는 기능이 없다.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
beforeEach(() => {
  invoke.mockImplementation(async (command: string) =>
    command === "list_fonts"
      ? [
          { name: "D2Coding", label: "D2Coding" },
          { name: "Malgun Gothic", label: "맑은 고딕" },
        ]
      : { version: "0.1.0", tauri: "2.13.0", webview: "150.0.1", os: "Windows 10.0.19045" },
  );
});
afterEach(cleanup);

describe("StyleDialog", () => {
  function setup(dark = false) {
    let current: EditorStyle = DEFAULT_STYLE;
    const onClose = vi.fn();
    function Host() {
      const [style, setStyle] = useState(DEFAULT_STYLE);
      current = style;
      return <StyleDialog style={style} dark={dark} onChange={setStyle} onClose={onClose} />;
    }
    render(<Host />);
    return { style: () => current, onClose };
  }
  const change = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("바꾸는 즉시 적용한다", async () => {
    const { style } = setup();
    await screen.findByRole("option", { name: "맑은 고딕" });
    change("글자색", "#112233");
    change("배경색", "#ffeecc");
    change("글꼴 이름", "Malgun Gothic");
    change("크기", "18");
    for (const name of ["굵게", "기울임", "밑줄"]) fireEvent.click(screen.getByLabelText(name));
    expect(style()).toEqual({
      light: { text: "#112233", background: "#ffeecc" },
      dark: DEFAULT_STYLE.dark,
      font: "Malgun Gothic",
      size: 18,
      bold: true,
      italic: true,
      underline: true,
    });
  });

  it("고르지 않은 색은 지금 테마의 색으로 보인다", () => {
    // 빌드하면 #ffffff가 #fff로 줄어든다.
    document.documentElement.style.setProperty("--bg", "#fff");
    document.documentElement.style.setProperty("--text", "#1f2328");
    setup();
    expect(screen.getByLabelText<HTMLInputElement>("배경색").getAttribute("value")).toBe("#ffffff");
    expect(screen.getByLabelText<HTMLInputElement>("글자색").getAttribute("value")).toBe("#1f2328");
  });

  it("다크 모드에서 바꾼 색은 다크 모드에만 쓴다", () => {
    const { style } = setup(true);
    change("글자색", "#abcdef");
    expect(style().dark.text).toBe("#abcdef");
    expect(style().light.text).toBeNull();
  });

  it("기본값으로 되돌리고, 닫기를 누르면 닫는다", () => {
    const { style, onClose } = setup();
    change("크기", "18");
    fireEvent.click(screen.getByRole("button", { name: "기본값으로" }));
    expect(style()).toEqual(DEFAULT_STYLE);
    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("오픈소스 라이선스", () => {
  it("정보 창 위에 목록이 뜨고, 펼치면 원문이 나온다", async () => {
    render(<AboutDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "오픈소스 라이선스" }));
    const summary = await screen.findByText("react 19.3.1");
    expect(screen.queryByText("MIT 원문")).toBeNull();

    const details = summary.closest("details")!;
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(screen.getByText("MIT 원문")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "https://npm/react" }));
    expect(openUrl).toHaveBeenCalledWith("https://npm/react");

    fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(screen.queryByText("react 19.3.1")).toBeNull();
    expect(screen.getByRole("button", { name: "확인" })).toBeTruthy();
  });
});

describe("AboutDialog", () => {
  it("버전과 만든이, 라이선스를 보여주고 복사한다", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<AboutDialog onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText("0.1.0")).toBeTruthy());
    expect(screen.getByText(/MIT/)).toBeTruthy();
    // Enter를 바로 누르면 닫혀야지, 메일 앱이 열리면 안 된다.
    expect(document.activeElement?.textContent).toBe("확인");
    fireEvent.click(screen.getByRole("button", { name: "idealful@gmail.com" }));
    expect(openUrl).toHaveBeenCalledWith("mailto:idealful@gmail.com");

    fireEvent.click(screen.getByRole("button", { name: "복사" }));
    await screen.findByRole("button", { name: "복사됨" });
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^beeMdEditor\n버전: 0\.1\.0\n/));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("OS: Windows 10.0.19045"));
  });
});
