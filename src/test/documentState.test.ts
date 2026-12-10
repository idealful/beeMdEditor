import { describe, expect, it } from "vitest";
import {
  isDirty,
  loadedDocument,
  newDocument,
  textForDisk,
  windowTitle,
} from "../file/documentState";

describe("문서 상태", () => {
  const doc = loadedDocument("C:\\docs\\code-tour.md", { text: "# 제목\r\n본문\r\n", bom: false, version: "v1" });
  const edited = { ...doc, text: doc.text + "추가" };

  it("연 직후에는 변경 없음이고 제목에 파일명이 보인다", () => {
    expect(doc.text).toBe("# 제목\n본문\n");
    expect(isDirty(doc)).toBe(false);
    expect(windowTitle(doc)).toBe("beeMdEditor - code-tour.md");
  });

  it("수정하면 변경 표시가 붙는다", () => {
    expect(isDirty(edited)).toBe(true);
    expect(windowTitle(edited)).toBe("beeMdEditor - code-tour.md ●");
  });

  it("디스크에 쓸 때 원래 줄바꿈으로 되돌린다", () => {
    expect(textForDisk(edited)).toBe("# 제목\r\n본문\r\n추가");
  });

  it("새 문서는 제목 없음, LF, BOM 없음이다", () => {
    expect(windowTitle(newDocument())).toBe("beeMdEditor - 제목 없음");
    expect(isDirty(newDocument())).toBe(false);
    expect(newDocument()).toMatchObject({ path: null, eol: "\n", bom: false });
  });

  it("BOM 여부를 기억한다", () => {
    expect(loadedDocument("C:\\a.md", { text: "x", bom: true, version: "v1" }).bom).toBe(true);
  });
});
