import { describe, expect, it } from "vitest";
import { detectEol, toLf, withEol } from "../file/eol";

describe("줄바꿈", () => {
  it("첫 줄바꿈으로 종류를 감지한다", () => {
    expect(detectEol("a\r\nb\r\n")).toBe("\r\n");
    expect(detectEol("a\nb")).toBe("\n");
    expect(detectEol("a\nb\r\n")).toBe("\n");
  });

  it("줄바꿈이 없으면 LF로 본다", () => {
    expect(detectEol("one line")).toBe("\n");
  });

  it("편집기용 LF로 바꾸고 원래 줄바꿈으로 되돌린다", () => {
    expect(toLf("a\r\nb")).toBe("a\nb");
    expect(toLf("a\rb")).toBe("a\nb");
    expect(withEol("a\nb\n", "\r\n")).toBe("a\r\nb\r\n");
    expect(withEol("a\nb\n", "\n")).toBe("a\nb\n");
  });
});
