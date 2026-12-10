import { describe, expect, it } from "vitest";
import { classifyLink } from "../preview/links";

const BASE = "C:\\docs";

describe("classifyLink", () => {
  it("http(s)는 외부 링크", () => {
    expect(classifyLink("https://tauri.app", BASE)).toEqual({
      kind: "external",
      url: "https://tauri.app",
    });
    expect(classifyLink("http://a.b", BASE)).toEqual({ kind: "external", url: "http://a.b" });
  });

  it("#제목은 문서 안 이동", () => {
    expect(classifyLink("#코드-투어", BASE)).toEqual({ kind: "anchor", id: "코드-투어" });
    expect(classifyLink("#%EC%BD%94%EB%93%9C", BASE)).toEqual({ kind: "anchor", id: "코드" });
    expect(classifyLink("#100%", BASE)).toEqual({ kind: "anchor", id: "100%" });
  });

  it("상대 경로 마크다운은 파일", () => {
    const file = { kind: "file", path: "C:\\docs\\specs\\design.md" };
    expect(classifyLink("specs/design.md", BASE)).toEqual(file);
    expect(classifyLink("specs/design.md#intro", BASE)).toEqual(file);
    expect(classifyLink("A.MARKDOWN", BASE)).toEqual({
      kind: "file",
      path: "C:\\docs\\A.MARKDOWN",
    });
  });

  it("저장 전 문서의 상대 경로는 무시", () => {
    expect(classifyLink("specs/design.md", null)).toEqual({ kind: "ignore" });
  });

  it.each(["a.pdf", "run.exe", "file:///C:/a.md", "javascript:x", "//x.com/a.md", "", null])(
    "나머지는 무시: %s",
    (href) => {
      expect(classifyLink(href, BASE)).toEqual({ kind: "ignore" });
    },
  );
});
