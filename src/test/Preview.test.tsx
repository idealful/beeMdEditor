import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Preview, type PreviewHandle } from "../preview/Preview";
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

describe("Preview 보이는 부분만 배치", () => {
  /**
   * jsdom에는 배치가 없어서 위치를 직접 정한다. 문서 기준 높이를 주면 스크롤에 따라 화면 위치가 바뀐다.
   * 실제 앱에서 화면 밖 요소의 안쪽 위치를 재면 그 요소를 그때그때 배치해야 해서 앱이 멈춘다.
   */
  function layout(view: HTMLElement, height: number) {
    let scrollTop = 0;
    Object.defineProperty(view, "scrollTop", {
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value;
      },
    });
    Object.defineProperty(view, "clientHeight", { value: height });
    Object.defineProperty(view, "scrollHeight", { value: 100_000 });
    view.getBoundingClientRect = () => ({ top: 0, bottom: height }) as DOMRect;
    const measured = new Set<Element>();
    const place = (element: Element, top: number, height = 20) => {
      element.getBoundingClientRect = () => {
        measured.add(element);
        return { top: top - scrollTop, bottom: top + height - scrollTop } as DOMRect;
      };
      return (next: number) => (top = next);
    };
    return { place, measured };
  }

  const list = (count: number) =>
    Array.from({ length: count }, (_, i) => `- 항목${i}`).join("\n");

  it("화면에서 먼 덩어리는 바깥 위치만 재고 안쪽은 재지 않는다", () => {
    const onTopLineChange = vi.fn();
    render(preview(newRenderer()(`가\n\n${list(3)}`), { onTopLineChange, lineCount: 5 }));
    const view = document.querySelector<HTMLElement>(".preview")!;
    const { place, measured } = layout(view, 500);
    place(screen.getByText("가"), 0);
    place(document.querySelector("ul")!, 10_000, 60);
    const items = [...document.querySelectorAll("li")];
    items.forEach((item, i) => place(item, 10_000 + i * 20));

    fireEvent.scroll(view);
    expect(onTopLineChange).toHaveBeenCalled();
    expect(measured.has(document.querySelector("ul")!)).toBe(true);
    expect(items.filter((item) => measured.has(item))).toEqual([]);
  });

  it("화면 근처의 덩어리는 안쪽 줄까지 재서 맞춘다", () => {
    const onTopLineChange = vi.fn();
    render(preview(newRenderer()(`가\n\n${list(3)}`), { onTopLineChange, lineCount: 5 }));
    const view = document.querySelector<HTMLElement>(".preview")!;
    const { place } = layout(view, 500);
    place(screen.getByText("가"), 0);
    place(document.querySelector("ul")!, 10_000, 60);
    document.querySelectorAll("li").forEach((item, i) => place(item, 10_000 + i * 20));

    view.scrollTop = 10_030;
    fireEvent.scroll(view);
    // 둘째 항목(3번 줄)과 셋째 항목(4번 줄) 사이의 가운데
    expect(onTopLineChange).toHaveBeenLastCalledWith(3.5);
  });

  it("먼 곳으로 옮긴 뒤 실제 높이로 배치되면 다음 화면에서 다시 맞춘다", () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const nextFrame = () => frames.splice(0).forEach((callback) => callback(0));

    const ref = createRef<PreviewHandle>();
    render(preview(newRenderer()("가\n\n나\n\n다"), { ref, lineCount: 5 }));
    const view = document.querySelector<HTMLElement>(".preview")!;
    const { place } = layout(view, 500);
    place(screen.getByText("가"), 0);
    place(screen.getByText("나"), 100);
    const moveLast = place(screen.getByText("다"), 200);

    ref.current!.scrollToLine(4);
    expect(view.scrollTop).toBe(200);

    // 화면에 들어온 "나"가 어림값보다 커서 "다"가 밀려났다.
    moveLast(300);
    nextFrame();
    nextFrame();
    expect(view.scrollTop).toBe(300);
    vi.restoreAllMocks();
  });

  it("미리보기가 사라지면 다시 맞추려던 예약도 취소한다", () => {
    const frames = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.set(frames.size + 1, callback);
      return frames.size;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => frames.delete(id));
    const nextFrame = () => {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach((callback) => callback(0));
    };

    const ref = createRef<PreviewHandle>();
    const { unmount } = render(preview(newRenderer()("가"), { ref }));
    const handle = ref.current!;
    handle.scrollToLine(0);
    nextFrame();
    unmount();
    expect(nextFrame).not.toThrow();
    vi.restoreAllMocks();
  });

  it("덩어리마다 원본 줄 수를 높이 어림값으로 남긴다", () => {
    render(preview(newRenderer()(`가\n\n${list(3)}`)));
    const [paragraph, items] = document.querySelectorAll<HTMLElement>(".markdown-block");
    expect(paragraph.style.getPropertyValue("--lines")).toBe("1");
    expect(items.style.getPropertyValue("--lines")).toBe("3");
  });
});
