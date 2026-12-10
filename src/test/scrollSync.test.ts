import { describe, expect, it } from "vitest";
import { lineForPreviewTop, previewTopForLine } from "../preview/scrollSync";

const anchors = [
  { line: 0, top: 0 },
  { line: 10, top: 200 },
  { line: 20, top: 600 },
];

describe("previewTopForLine", () => {
  it.each([
    [0, 0],
    [5, 100],
    [10, 200],
    [15, 400],
    [25, 600],
  ])("%d번째 줄 → %dpx", (line, top) => {
    expect(previewTopForLine(line, anchors)).toBe(top);
  });

  it("첫 기준점보다 앞이면 첫 기준점 위치", () => {
    expect(previewTopForLine(1, [{ line: 5, top: 50 }])).toBe(50);
  });

  it("기준점이 없으면 맨 위", () => {
    expect(previewTopForLine(3, [])).toBe(0);
  });

  it("같은 줄에 기준점이 겹치면 첫 값", () => {
    const nested = [
      { line: 5, top: 50 },
      { line: 5, top: 80 },
      { line: 9, top: 90 },
    ];
    expect(previewTopForLine(5, nested)).toBe(50);
  });
});

describe("lineForPreviewTop", () => {
  it.each([
    [0, 0],
    [100, 5],
    [400, 15],
    [9999, 20],
  ])("%dpx → %d번째 줄", (top, line) => {
    expect(lineForPreviewTop(top, anchors)).toBe(line);
  });

  it("기준점이 없으면 첫 줄", () => {
    expect(lineForPreviewTop(100, [])).toBe(0);
  });
});
