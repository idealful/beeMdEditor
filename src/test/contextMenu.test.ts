import { expect, it } from "vitest";
import { hasSafeContextMenu } from "../contextMenu";

it("글을 입력하는 곳에서만 기본 우클릭 메뉴를 띄운다", () => {
  document.body.innerHTML = `
    <div class="cm-editor">
      <div class="cm-gutters"><div id="gutter">1</div></div>
      <div class="cm-content" contenteditable="true">
        <div id="line">글 <span id="fold" contenteditable="false">…</span></div>
      </div>
      <div class="cm-panel"><label id="label">대/소문자<input id="checkbox" type="checkbox"></label>
        <input id="search"></div>
    </div>
    <div id="preview">글</div>`;
  const allowed = [...document.querySelectorAll("[id]")].filter(hasSafeContextMenu);
  expect(allowed.map((element) => element.id)).toEqual(["line", "search"]);
});
