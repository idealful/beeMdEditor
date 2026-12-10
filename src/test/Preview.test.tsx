import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Preview } from "../preview/Preview";
import { renderMarkdown } from "../preview/renderMarkdown";

afterEach(cleanup);

function setup(source: string) {
  const onLink = vi.fn();
  const html = renderMarkdown(source, { baseDir: null, toAssetUrl: (path) => path });
  render(
    <Preview html={html} lineCount={1} baseDir={null} onLink={onLink} onTopLineChange={() => {}} />,
  );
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
