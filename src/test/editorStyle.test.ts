import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_STYLE,
  loadEditorStyle,
  saveEditorStyle,
  styleVariables,
} from "../editor/editorStyle";

beforeEach(() => localStorage.clear());

describe("편집기 스타일", () => {
  it("저장한 적이 없으면 기본값이고, 저장하면 다시 읽힌다", () => {
    expect(loadEditorStyle()).toEqual(DEFAULT_STYLE);
    const style = { ...DEFAULT_STYLE, font: "Consolas", size: 18, bold: true };
    saveEditorStyle(style);
    expect(loadEditorStyle()).toEqual(style);
  });

  it.each(["깨진 값", "null", "[]", '{"size":"크게","font":3,"light":null,"dark":{"text":"red;"}}'])(
    "저장된 값이 이상하면 그 항목만 기본값으로 돌린다: %s",
    (raw) => {
      localStorage.setItem("editorStyle", raw);
      expect(loadEditorStyle()).toEqual(DEFAULT_STYLE);
    },
  );

  it("색은 라이트와 다크를 따로 쓴다", () => {
    const style = { ...DEFAULT_STYLE, light: { text: "#112233", background: "#ffeecc" } };
    expect(styleVariables(style, false)).toMatchObject({
      "--editor-text": "#112233",
      "--editor-bg": "#ffeecc",
    });
    const inDark = styleVariables(style, true);
    expect(inDark["--editor-text"]).toBeUndefined();
    expect(inDark["--editor-bg"]).toBeUndefined();
  });

  it("고른 글꼴이 없는 PC에서는 기본 글꼴로 넘어간다", () => {
    const variables = styleVariables({ ...DEFAULT_STYLE, font: "맑은 고딕" }, false);
    expect(variables["--editor-font"]).toBe('"맑은 고딕", var(--font-mono)');
    expect(styleVariables(DEFAULT_STYLE, false)["--editor-font"]).toBeUndefined();
  });

  it("크기와 굵게/기울임/밑줄을 CSS 값으로 바꾼다", () => {
    const style = { ...DEFAULT_STYLE, size: 20, bold: true, italic: true, underline: true };
    expect(styleVariables(style, false)).toMatchObject({
      "--editor-size": "20px",
      "--editor-weight": "bold",
      "--editor-slant": "italic",
      "--editor-decoration": "underline",
    });
  });
});
