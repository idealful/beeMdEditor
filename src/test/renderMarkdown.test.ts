import DOMPurify from "dompurify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer } from "../preview/renderMarkdown";

// Windows에서 convertFileSrc가 돌려주는 주소와 같은 모양
const toAssetUrl = (path: string) => `http://asset.localhost/${encodeURIComponent(path)}`;
const opts = { baseDir: "C:\\docs", toAssetUrl };
const render = (source: string) => htmlOf(source, opts);

function htmlOf(source: string, options: Parameters<typeof createRenderer>[0]): string {
  return createRenderer(options)(source)
    .map((block) => block.html)
    .join("");
}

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
  it("덩어리는 원본 줄 번호(0부터)를, 그 안의 요소는 덩어리 첫 줄부터 센 번호를 갖는다", () => {
    const blocks = createRenderer(opts)("# 제목\n\n- 하나\n- 둘\n\n```ts\nlet a\n```\n\n---");
    expect(blocks.map((block) => block.line)).toEqual([0, 2, 5, 9]);
    expect(blocks[0].html).toMatch(/<h1[^>]*data-line="0"/);
    expect(blocks[1].html).toMatch(/<li data-line="0">하나<\/li>\s*<li data-line="1">둘/);
    expect(blocks[2].html).toMatch(/<code[^>]*data-line="0"/);
    expect(blocks[3].html).toMatch(/<hr[^>]*data-line="0"/);
  });

  it("덩어리마다 원본에서 차지하는 줄 수를 알려준다. 뒤의 빈 줄은 세지 않는다", () => {
    const blocks = createRenderer(opts)("# 제목\n\n- 하나\n- 둘\n\n```ts\nlet a\n```\n\n---\n\n\n");
    expect(blocks.map((block) => block.lines)).toEqual([1, 2, 3, 1]);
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
    expect(htmlOf("![x](img/a.png)", { ...opts, baseDir: null })).toContain(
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

describe("덩어리 나누기", () => {
  const texts = (source: string) =>
    createRenderer(opts)(source).map((block) => {
      const view = document.createElement("div");
      view.innerHTML = block.html;
      return view.textContent!.replace(/\s+/g, " ").trim();
    });

  it("문단, 목록, 표는 각각 한 덩어리다", () => {
    expect(texts("가\n\n- 나\n- 다\n\n| 라 |\n|---|\n| 마 |")).toEqual(["가", "나 다", "라 마"]);
  });

  it.each([
    ["details", "<details><summary>열기</summary>\n\n안\n\n</details>"],
    ["겹친 태그", "<div><div>\n\n안\n\n</div>\n\n아직 안\n\n</div>"],
    ["가운데 정렬 p", '<p align="center">\n\n<img src="a.png">\n\n</p>'],
    ["표", "<table><tr><td>\n\n안\n\n</td></tr></table>"],
    ["글 속의 닫지 않은 태그", "앞 <b>굵게\n\n이어서\n\n</b>"],
    ["주석", "<!-- 시작\n\n안\n\n끝 -->"],
  ])("여러 문단에 걸친 HTML은 닫힐 때까지 한 덩어리로 묶는다: %s", (_name, html) => {
    const lastLine = html.split("\n").length + 3;
    const lines = createRenderer(opts)(`앞\n\n${html}\n\n뒤`).map((block) => block.line);
    // 주석은 화면에 안 나와서 덩어리도 없다.
    expect(lines).toEqual(html.startsWith("<!--") ? [0, lastLine] : [0, 2, lastLine]);
  });

  it("묶은 덩어리 안에서도 마크다운과 HTML 구조가 살아 있다", () => {
    const view = document.createElement("div");
    view.innerHTML = render("<details>\n\n**안**\n\n</details>\n\n밖");
    expect(view.querySelector("details strong")?.textContent).toBe("안");
    expect(view.querySelector("details")?.textContent).not.toContain("밖");
  });

  it("짝이 없는 닫는 태그가 있어도 다음 덩어리가 밀리지 않는다", () => {
    expect(texts("가\n\n</div>\n\n나\n\n</details>\n\n다")).toEqual(["가", "나", "다"]);
  });

  it("한 덩어리가 아주 커도 변환한다", () => {
    const list = createRenderer(opts)("- 가\n".repeat(40_000));
    expect(list.length).toBe(1);
    const html = createRenderer(opts)("<div>\n\n" + "가\n\n".repeat(70_000));
    expect(html.length).toBe(1);
  }, 60_000);

  it("화면에 아무것도 안 나오는 덩어리는 뺀다", () => {
    expect(texts("<!-- 주석 -->\n\n# 제목")).toEqual(["제목"]);
  });
});

describe("다시 변환하기", () => {
  afterEach(() => vi.restoreAllMocks());

  it("바뀐 덩어리만 다시 정화한다", () => {
    const renderer = createRenderer(opts);
    const before = renderer("# 제목\n\n첫째\n\n둘째");
    const sanitize = vi.spyOn(DOMPurify, "sanitize");

    const after = renderer("# 제목\n\n첫째 고침\n\n둘째");
    const sanitized = sanitize.mock.calls.map(([dirty]) => String(dirty)).join("");
    expect(sanitized).toContain("첫째 고침");
    expect(sanitized).not.toMatch(/제목|둘째/);
    expect(after.map((block) => block.html)).toEqual([
      before[0].html,
      expect.stringContaining("첫째 고침"),
      before[2].html,
    ]);
  });

  it("앞에 줄이 늘어도 뒤 덩어리는 다시 정화하지 않고 줄 번호만 옮긴다", () => {
    const renderer = createRenderer(opts);
    renderer("가\n\n나");
    const sanitize = vi.spyOn(DOMPurify, "sanitize");
    expect(renderer("\n\n가\n\n나").map((block) => block.line)).toEqual([2, 4]);
    expect(sanitize).not.toHaveBeenCalled();
  });

  it("다른 곳의 글이 덩어리를 바꾸면 함께 바뀐다", () => {
    const renderer = createRenderer(opts);
    renderer("[링크][a]\n\n[a]: https://one.com");
    expect(renderer("[링크][a]\n\n[a]: https://two.com")[0].html).toContain("https://two.com");
  });
});
