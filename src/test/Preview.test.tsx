import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Preview } from "../preview/Preview";
import { createRenderer, type Block } from "../preview/renderMarkdown";

afterEach(cleanup);

const newRenderer = () => createRenderer({ baseDir: null, toAssetUrl: (path) => path });

function preview(blocks: Block[], props: Partial<ComponentProps<typeof Preview>> = {}) {
  return (
    <Preview
      blocks={blocks}
      lineCount={1}
      baseDir={null}
      onLink={() => {}}
      onTopLineChange={() => {}}
      {...props}
    />
  );
}

function setup(source: string) {
  const onLink = vi.fn();
  render(preview(newRenderer()(source), { onLink }));
  return onLink;
}

/** 실제 브라우저에서 화면이 다른 주소로 넘어가는 기본 동작이 막혔는지 */
function clickIsPrevented(element: Element, type = "click"): boolean {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true });
  fireEvent(element, event);
  return event.defaultPrevented;
}

describe("Preview 링크", () => {
  it("외부 링크는 기본 이동을 막고 onLink로 넘긴다", () => {
    const onLink = setup("[**열기**](https://x.com)");
    expect(clickIsPrevented(screen.getByText("열기"))).toBe(true);
    expect(onLink).toHaveBeenCalledExactlyOnceWith({ kind: "external", url: "https://x.com" });
  });

  it("휠 클릭으로도 화면이 넘어가지 않는다", () => {
    setup("[열기](https://x.com)");
    expect(clickIsPrevented(screen.getByText("열기"), "auxclick")).toBe(true);
  });

  it("처리할 수 없는 링크도 기본 이동은 막는다", () => {
    const onLink = setup("[열기](a.pdf)");
    expect(clickIsPrevented(screen.getByText("열기"))).toBe(true);
    expect(onLink).not.toHaveBeenCalled();
  });

  it("#제목 링크는 미리보기 안의 제목으로 이동한다", () => {
    const onLink = setup("[가기](#코드-투어)\n\n# 코드 투어");
    const heading = screen.getByRole("heading", { name: "코드 투어" });
    heading.scrollIntoView = vi.fn();
    expect(clickIsPrevented(screen.getByText("가기"))).toBe(true);
    expect(heading.scrollIntoView).toHaveBeenCalledOnce();
    expect(onLink).not.toHaveBeenCalled();
  });

  it("링크가 아닌 곳을 누르면 아무 일도 없다", () => {
    const onLink = setup("본문");
    expect(clickIsPrevented(screen.getByText("본문"))).toBe(false);
    expect(onLink).not.toHaveBeenCalled();
  });
});

describe("Preview 고쳐 그리기", () => {
  /** 글을 차례로 바꾸며, 바꾸기 전후의 요소를 비교할 수 있게 한다. */
  function edit(first: string) {
    const toBlocks = newRenderer();
    const { rerender } = render(preview(toBlocks(first)));
    return (next: string) => rerender(preview(toBlocks(next)));
  }
  const texts = () =>
    [...document.querySelectorAll(".markdown-body p")].map((paragraph) => paragraph.textContent);

  it("바뀐 덩어리만 새로 만들고 나머지 요소는 그대로 둔다", () => {
    const change = edit("가\n\n나\n\n다");
    const [first, , last] = document.querySelectorAll(".markdown-body p");
    change("가\n\n나 고침\n\n다");
    expect(texts()).toEqual(["가", "나 고침", "다"]);
    expect(screen.getByText("가")).toBe(first);
    expect(screen.getByText("다")).toBe(last);
  });

  it.each([
    ["가운데에 넣기", "가\n\n나", "가\n\n새\n\n나", ["가", "새", "나"]],
    ["맨 앞에 넣기", "가", "새\n\n가", ["새", "가"]],
    ["지우기", "가\n\n나\n\n다", "가\n\n다", ["가", "다"]],
    ["똑같은 문단 사이에 하나 더", "가\n\n가", "가\n\n가\n\n가", ["가", "가", "가"]],
    ["똑같은 문단 하나 지우기", "가\n\n가\n\n가", "가\n\n가", ["가", "가"]],
    ["떨어진 두 곳 고치기", "가\n\n나\n\n다\n\n라", "A\n\n나\n\nC\n\n라", ["A", "나", "C", "라"]],
    ["모두 지우기", "가\n\n나", "", []],
  ])("%s", (_name, before, after, expected) => {
    edit(before)(after);
    expect(texts()).toEqual(expected);
  });

  it("펼쳐 둔 details는 다른 곳을 고쳐도 접히지 않는다", () => {
    const change = edit("<details><summary>열기</summary>안</details>\n\n글");
    document.querySelector("details")!.open = true;
    change("<details><summary>열기</summary>안</details>\n\n글 고침");
    expect(document.querySelector("details")!.open).toBe(true);
  });

  it("앞에 줄이 늘면 그대로 둔 덩어리의 줄도 따라 옮겨진다", () => {
    const toBlocks = newRenderer();
    const onTopLineChange = vi.fn();
    const props = { onTopLineChange, lineCount: 100 };
    const { rerender } = render(preview(toBlocks("가\n\n나"), props));
    rerender(preview(toBlocks("\n\n\n\n가\n\n나"), props));

    // jsdom에는 배치가 없어서, 마지막 문단이 화면 맨 위에 닿은 것처럼 위치를 정해준다.
    const top = (element: Element, y: number) => {
      element.getBoundingClientRect = () => ({ top: y }) as DOMRect;
    };
    const view = document.querySelector(".preview")!;
    top(view, 0);
    Object.defineProperty(view, "scrollHeight", { value: 1000 });
    view.scrollTop = 50;
    top(screen.getByText("가"), -50);
    top(screen.getByText("나"), 0);
    fireEvent.scroll(view);
    expect(onTopLineChange).toHaveBeenLastCalledWith(6);
  });
});
