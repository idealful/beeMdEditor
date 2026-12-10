import { describe, expect, it } from "vitest";
import { dirName, fileName, resolveRelative } from "../file/paths";

describe("fileName / dirName", () => {
  it("전체 경로에서 파일명과 폴더를 나눈다", () => {
    expect(fileName("C:\\docs\\code-tour.md")).toBe("code-tour.md");
    expect(dirName("C:\\docs\\code-tour.md")).toBe("C:\\docs");
  });

  it("드라이브 바로 아래 파일의 폴더는 드라이브 루트다", () => {
    expect(dirName("C:\\a.md")).toBe("C:\\");
  });
});

describe("resolveRelative", () => {
  it("상대 경로를 절대 경로로 바꾼다", () => {
    expect(resolveRelative("C:\\docs\\guide", "../img/a.png")).toBe("C:\\docs\\img\\a.png");
    expect(resolveRelative("C:\\docs", "./a.png")).toBe("C:\\docs\\a.png");
    expect(resolveRelative("C:\\", "a.png")).toBe("C:\\a.png");
  });

  it("퍼센트 인코딩을 푼다", () => {
    expect(resolveRelative("C:\\docs", "img/my%20pic.png")).toBe("C:\\docs\\img\\my pic.png");
  });

  it("잘못된 퍼센트 문자가 있어도 예외를 던지지 않는다", () => {
    expect(resolveRelative("C:\\docs", "100%.png")).toBe("C:\\docs\\100%.png");
  });

  it("뒤에 붙은 #제목과 ?쿼리는 경로에서 뺀다", () => {
    expect(resolveRelative("C:\\docs", "b.md#intro")).toBe("C:\\docs\\b.md");
    expect(resolveRelative("C:\\docs", "a.png?raw=true")).toBe("C:\\docs\\a.png");
  });

  it("루트보다 위로 올라가지 않는다", () => {
    expect(resolveRelative("C:\\docs", "../../../a.png")).toBe("C:\\a.png");
    expect(resolveRelative("\\\\nas\\share\\docs", "../../../a.png")).toBe(
      "\\\\nas\\share\\a.png",
    );
  });

  it.each([
    "https://x.com/a.png",
    "http://x",
    "data:image/png;base64,AA",
    "#intro",
    "mailto:a@b.c",
    "D:\\x.png",
    "\\\\nas\\x.png",
    "/a.png",
    "",
  ])("상대 경로가 아니면 null: %s", (href) => {
    expect(resolveRelative("C:\\docs", href)).toBeNull();
  });
});
