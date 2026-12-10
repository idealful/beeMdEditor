/** 원본 줄과 미리보기 세로 위치가 만나는 지점 */
export interface Anchor {
  line: number;
  top: number;
}

/** 원본의 줄이 미리보기의 어느 높이에 있는지. anchors는 줄 오름차순. */
export function previewTopForLine(line: number, anchors: Anchor[]): number {
  return interpolate(line, anchors, "line", "top");
}

/** 미리보기의 높이가 원본의 몇 번째 줄인지. 소수일 수 있다. */
export function lineForPreviewTop(top: number, anchors: Anchor[]): number {
  return interpolate(top, anchors, "top", "line");
}

function interpolate(
  value: number,
  anchors: Anchor[],
  from: keyof Anchor,
  to: keyof Anchor,
): number {
  if (anchors.length === 0) return 0;

  // value 이상인 첫 기준점을 이진 탐색으로 찾는다.
  let low = 0;
  let high = anchors.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (anchors[mid][from] < value) low = mid + 1;
    else high = mid;
  }
  if (low === anchors.length) return anchors[low - 1][to];
  const after = anchors[low];
  if (low === 0 || after[from] === value) return after[to];

  const before = anchors[low - 1];
  const ratio = (value - before[from]) / (after[from] - before[from]);
  return before[to] + ratio * (after[to] - before[to]);
}
