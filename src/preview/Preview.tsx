import { useImperativeHandle, useLayoutEffect, useRef, type MouseEvent, type Ref } from "react";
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
      el.scrollTop = previewTopForLine(line, anchors());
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
  for (const { html } of after.slice(head, after.length - tail)) {
    const element = document.createElement("div");
    element.className = "markdown-block";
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
  const origin = container.getBoundingClientRect().top - container.scrollTop;
  const anchors: Anchor[] = [{ line: 0, top: 0 }];
  [...article.children].forEach((element, i) => {
    for (const el of element.querySelectorAll<HTMLElement>("[data-line]")) {
      anchors.push({
        line: blocks[i].line + Number(el.dataset.line),
        top: el.getBoundingClientRect().top - origin,
      });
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
