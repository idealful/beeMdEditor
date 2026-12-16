import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type MouseEvent, type Ref } from "react";
import { classifyLink, type LinkAction } from "./links";
import { ID_PREFIX, type Block } from "./renderMarkdown";
import { lineForPreviewTop, previewTopForLine, type Anchor } from "./scrollSync";
import "./preview.css";

export interface PreviewHandle {
  /** 원본의 줄(0부터, 소수 가능)이 맨 위에 오게 한다. Infinity면 맨 아래로. */
  scrollToLine(line: number): void;
  focus(): void;
}

interface PreviewProps {
  /** createRenderer로 만든, 이미 정화된 덩어리 */
  blocks: Block[];
  lineCount: number;
  baseDir: string | null;
  onLink: (action: LinkAction) => void;
  onTopLineChange: (line: number) => void;
  ref?: Ref<PreviewHandle>;
}

export function Preview({
  blocks,
  lineCount,
  baseDir,
  onLink,
  onTopLineChange,
  ref,
}: PreviewProps) {
  const container = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  /** 지금 article 안에 그려져 있는 덩어리. 자식 요소와 순서가 같다. */
  const drawn = useRef<Block[]>([]);
  /** 다시 맞추려고 기다리는 화면. 새로 옮기면 지난 것은 취소한다. */
  const settling = useRef(0);

  // 사라진 뒤에 맞추려 하면 요소가 없어서 오류가 난다.
  useEffect(() => () => cancelAnimationFrame(settling.current), []);

  useLayoutEffect(() => {
    replaceChanged(article.current!, drawn.current, blocks);
    drawn.current = blocks;
  }, [blocks]);

  function anchors(): Anchor[] {
    return collectAnchors(container.current!, article.current!, drawn.current, lineCount);
  }

  useImperativeHandle(ref, () => ({
    scrollToLine(line) {
      const el = container.current!;
      const place = () => {
        el.scrollTop = previewTopForLine(line, anchors());
      };
      place();
      // 화면 밖이던 부분은 어림한 높이로 있다가, 화면에 들어온 뒤 화면에서야 실제 높이로 배치된다.
      cancelAnimationFrame(settling.current);
      settling.current = requestAnimationFrame(() => {
        settling.current = requestAnimationFrame(place);
      });
    },
    focus() {
      container.current!.focus({ preventScroll: true });
    },
  }));

  function handleScroll() {
    const el = container.current!;
    const atBottom = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    onTopLineChange(atBottom ? lineCount : lineForPreviewTop(el.scrollTop, anchors()));
  }

  function handleClick(event: MouseEvent) {
    const link = (event.target as Element).closest("a, area");
    if (!link) return;
    // 어떤 링크든 앱 화면이 다른 주소로 넘어가면 편집 중인 글을 잃는다.
    event.preventDefault();
    if (event.type !== "click") return;

    const action = classifyLink(link.getAttribute("href"), baseDir);
    if (action.kind === "anchor") scrollToId(container.current!, action.id);
    else if (action.kind !== "ignore") onLink(action);
  }

  return (
    <div
      ref={container}
      className="preview"
      tabIndex={0}
      onScroll={handleScroll}
      onClick={handleClick}
      onAuxClick={handleClick}
    >
      <article ref={article} className="markdown-body" />
    </div>
  );
}

/** 앞뒤로 같은 덩어리는 그대로 두고, 그 사이만 새로 그린다. 긴 문서를 고칠 때 멈추지 않게 한다. */
function replaceChanged(article: HTMLElement, before: Block[], after: Block[]) {
  const shorter = Math.min(before.length, after.length);
  let head = 0;
  while (head < shorter && before[head].html === after[head].html) head++;
  let tail = 0;
  while (tail < shorter - head && before.at(-1 - tail)!.html === after.at(-1 - tail)!.html) tail++;

  const old = [...article.children].slice(head, before.length - tail);
  for (const element of old) element.remove();

  const changed = document.createDocumentFragment();
  for (const { lines, html } of after.slice(head, after.length - tail)) {
    const element = document.createElement("div");
    element.className = "markdown-block";
    // 화면 밖에 있는 동안은 이 줄 수로 높이를 어림한다. preview.css 참고
    element.style.setProperty("--lines", String(lines));
    element.innerHTML = html;
    changed.append(element);
  }
  article.insertBefore(changed, article.children[head] ?? null);
}

function collectAnchors(
  container: HTMLElement,
  article: HTMLElement,
  blocks: Block[],
  lineCount: number,
): Anchor[] {
  const view = container.getBoundingClientRect();
  const origin = view.top - container.scrollTop;
  // 이 범위 밖의 요소는 배치를 건너뛰고 있을 수 있다. 그 안쪽 위치를 물으면 그 자리에서 배치하느라
  // 긴 문서에서는 앱이 멈춘다. 바깥 위치는 어림한 높이로 이미 정해져 있어서 물어도 된다.
  const near = { top: view.top - container.clientHeight, bottom: view.bottom + container.clientHeight };
  const anchors: Anchor[] = [{ line: 0, top: 0 }];
  [...article.children].forEach((wrapper, i) => {
    for (const element of wrapper.children) {
      const rect = element.getBoundingClientRect();
      const inside = rect.bottom >= near.top && rect.top <= near.bottom;
      const targets = inside ? [element, ...element.querySelectorAll("[data-line]")] : [element];
      for (const el of targets as HTMLElement[]) {
        if (el.dataset.line === undefined) continue;
        anchors.push({
          line: blocks[i].line + Number(el.dataset.line),
          top: (el === element ? rect : el.getBoundingClientRect()).top - origin,
        });
      }
    }
  });
  anchors.push({ line: lineCount, top: container.scrollHeight });
  return anchors;
}

function scrollToId(container: HTMLElement, id: string) {
  const name = ID_PREFIX + id;
  const target = [...container.querySelectorAll("[id], [name]")].find(
    (el) => el.id === name || el.getAttribute("name") === name,
  );
  target?.scrollIntoView();
}
