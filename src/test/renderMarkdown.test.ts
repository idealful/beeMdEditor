import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../preview/renderMarkdown";

// Windows에서 convertFileSrc가 돌려주는 주소와 같은 모양
const toAssetUrl = (path: string) => `http://asset.localhost/${encodeURIComponent(path)}`;
const opts = { baseDir: "C:\\docs", toAssetUrl };
const render = (source: string) => renderMarkdown(source, opts);

describe("GFM", () => {
  it("표", () => {
    const html = render("| a | b |\n|---|--:|\n| 1 | 2 |");
    expect(html).toContain("<table");
    expect(html).toMatch(/<td style="text-align:\s?right;?">2<\/td>/);
  });

  it("취소선", () => {
    expect(render("~~취소~~")).toMatch(/<s>취소<\/s>/);
  });

  it("체크리스트", () => {
    const view = document.createElement("div");
    view.innerHTML = render("- [x] 완료\n- [ ] 할일");
    const boxes = [...view.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes.map((box) => box.checked)).toEqual([true, false]);
  });

  it("아는 언어의 코드 블록은 강조하고, 모르는 언어는 이스케이프만 한다", () => {
    expect(render("```ts\nconst a = 1\n```")).toContain('class="hljs');
    expect(render("```ts\nconst a = 1\n```")).toContain("hljs-keyword");
    expect(render("```없는언어\n<b>\n```")).toContain("&lt;b&gt;");
  });

  it("http 주소만 자동 링크하고 README.md 같은 파일명은 그대로 둔다", () => {
    expect(render("https://tauri.app 참고")).toContain('<a href="https://tauri.app"');
    expect(render("README.md 참고")).not.toContain("<a");
  });
});

describe("줄 번호", () => {
  it("블록마다 원본 줄 번호(0부터)를 붙인다", () => {
    const html = render("# 제목\n\n본문\n\n```ts\nlet a\n```\n\n---");
    expect(html).toMatch(/<h1[^>]*data-line="0"/);
    expect(html).toMatch(/<p[^>]*data-line="2"/);
    expect(html).toMatch(/<code[^>]*data-line="4"/);
    expect(html).toMatch(/<hr[^>]*data-line="8"/);
  });
});

describe("제목 id", () => {
  it("GitHub처럼 소문자, 문장부호 제거, 공백은 하이픈", () => {
    expect(render("## 1. 먼저 큰 그림: Spring과")).toContain(
      'id="user-content-1-먼저-큰-그림-spring과"',
    );
  });

  it("같은 제목이 반복되면 번호를 붙인다", () => {
    const html = render("# 개요\n\n# 개요");
    expect(html).toContain('id="user-content-개요"');
    expect(html).toContain('id="user-content-개요-1"');
  });

  it("document 속성과 이름이 같은 제목도 id를 유지한다", () => {
    expect(render("# Links")).toContain('id="user-content-links"');
  });
});

describe("이미지", () => {
  it("상대 경로는 문서 폴더 기준 주소로 바꾼다", () => {
    const expected = `src="${toAssetUrl("C:\\docs\\img\\a.png")}"`;
    expect(render("![x](img/a.png)")).toContain(expected);
    expect(render('<img src="img/a.png" width="10">')).toContain(expected);
  });

  it("한글 파일명도 찾는다", () => {
    expect(render("![x](그림.png)")).toContain(`src="${toAssetUrl("C:\\docs\\그림.png")}"`);
  });

  it("웹 이미지와, 저장 전 문서의 상대 경로는 그대로 둔다", () => {
    expect(render("![x](https://x.com/a.png)")).toContain('src="https://x.com/a.png"');
    expect(renderMarkdown("![x](img/a.png)", { ...opts, baseDir: null })).toContain(
      'src="img/a.png"',
    );
  });
});

describe("정화", () => {
  it.each([
    ["script", "<script>alert(1)</script>", /<script/i],
    ["이벤트 속성", '<img src=x onerror="alert(1)">', /onerror/i],
    ["iframe", '<iframe src="https://x"></iframe>', /<iframe/i],
    ["javascript: 링크", '<a href="javascript:alert(1)">a</a>', /javascript:/i],
    ["마크다운 javascript: 링크", "[a](javascript:alert(1))", /href=/i],
    ["앱 화면을 바꾸는 style", "<style>body{display:none}</style>", /<style/i],
    ["화면을 이동시키는 form", '<form action="https://x"><button>a</button></form>', /<form/i],
  ])("%s 제거", (_name, source, forbidden) => {
    expect(render(source)).not.toMatch(forbidden);
  });

  it("안전한 HTML은 남긴다", () => {
    expect(render("<details><summary>열기</summary>내용</details>")).toContain("<details>");
  });
});
