import { describe, expect, it } from "vitest";
import { loadedDocument, newDocument } from "../file/documentState";
import {
  cursorInfo,
  documentStats,
  encodingLabel,
  eolLabel,
  formatCount,
} from "../file/statusInfo";

describe("상태 표시줄 값", () => {
  it("길이는 디스크 기준 글자 수, 줄은 마지막 빈 줄까지 센다", () => {
    expect(documentStats(loadedDocument("C:\\a.md", { text: "ab\r\ncd\r\n", bom: false, version: "v1" }))).toEqual({
      length: 8,
      lines: 3,
    });
    expect(documentStats(newDocument())).toEqual({ length: 0, lines: 1 });
  });

  it("커서 위치는 1부터 세고 CRLF는 2글자로 센다", () => {
    expect(cursorInfo("ab\ncd", 4, "\n")).toEqual({ line: 2, column: 2, position: 5 });
    expect(cursorInfo("ab\ncd", 4, "\r\n")).toEqual({ line: 2, column: 2, position: 6 });
    expect(cursorInfo("", 0, "\n")).toEqual({ line: 1, column: 1, position: 1 });
    expect(cursorInfo("ab", 2, "\n")).toEqual({ line: 1, column: 3, position: 3 });
  });

  it("줄바꿈 바로 앞 커서는 아직 윗줄이다", () => {
    expect(cursorInfo("ab\ncd", 2, "\n")).toEqual({ line: 1, column: 3, position: 3 });
    expect(cursorInfo("ab\ncd", 3, "\n")).toEqual({ line: 2, column: 1, position: 4 });
  });

  it("표기", () => {
    expect(eolLabel("\n")).toBe("Unix (LF)");
    expect(eolLabel("\r\n")).toBe("Windows (CR LF)");
    expect(encodingLabel(false)).toBe("UTF-8");
    expect(encodingLabel(true)).toBe("UTF-8 BOM");
    expect(formatCount(58724)).toBe("58,724");
  });
});
