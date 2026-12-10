import { useImperativeHandle, useRef, type MouseEvent, type Ref } from "react";
import { classifyLink, type LinkAction } from "./links";
import { ID_PREFIX } from "./renderMarkdown";
import { lineForPreviewTop, previewTopForLine, type Anchor } from "./scrollSync";
import "./preview.css";

export interface PreviewHandle {
  /** 원본의 줄(0부터, 소수 가능)이 맨 위에 오게 한다. Infinity면 맨 아래로. */
  scrollToLine(line: number): void;
  focus(): void;
}

interface PreviewProps {
  /** renderMarkdown이 돌려준, 이미 정화된 HTML */
  html: string;
  lineCount: number;
  baseDir: string | null;
  onLink: (action: LinkAction) => void;
  onTopLineChange: (line: number) => void;
  ref?: Ref<PreviewHandle>;
}

export function Preview({ html, lineCount, baseDir, onLink, onTopLineChange, ref }: PreviewProps) {
  const container = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    scrollToLine(line) {
      const el = container.current!;
      el.scrollTop = previewTopForLine(line, collectAnchors(el, lineCount));
    },
    focus() {
      container.current!.focus({ preventScroll: true });
    },
  }));

  function handleScroll() {
    const el = container.current!;
    const atBottom = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
    onTopLineChange(
      atBottom ? lineCount : lineForPreviewTop(el.scrollTop, collectAnchors(el, lineCount)),
    );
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
      <article className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function collectAnchors(container: HTMLElement, lineCount: number): Anchor[] {
  const origin = container.getBoundingClientRect().top - container.scrollTop;
  const blocks = [...container.querySelectorAll<HTMLElement>("[data-line]")].map((el) => ({
    line: Number(el.dataset.line),
    top: el.getBoundingClientRect().top - origin,
  }));
  return [{ line: 0, top: 0 }, ...blocks, { line: lineCount, top: container.scrollHeight }];
}

function scrollToId(container: HTMLElement, id: string) {
  const name = ID_PREFIX + id;
  const target = [...container.querySelectorAll("[id], [name]")].find(
    (el) => el.id === name || el.getAttribute("name") === name,
  );
  target?.scrollIntoView();
}
