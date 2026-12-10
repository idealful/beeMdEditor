import { tasklist } from "@mdit/plugin-tasklist";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import MarkdownIt from "markdown-it";
import { resolveRelative } from "../file/paths";

export interface RenderOptions {
  /** 문서가 있는 폴더. 아직 저장하지 않은 문서면 null */
  baseDir: string | null;
  /** 디스크의 파일을 화면에서 쓸 수 있는 주소로 바꾼다 */
  toAssetUrl: (absPath: string) => string;
}

/**
 * 문서 안의 id와 name 앞에 DOMPurify가 붙이는 접두어.
 * `# Links` 같은 제목이 document.links를 가리는 일을 막는다.
 */
export const ID_PREFIX = "user-content-";

const md = createMarkdownIt();

/** 마크다운을 정화된 HTML로 바꾼다. 문서 안의 스크립트는 남지 않는다. */
export function renderMarkdown(source: string, { baseDir, toAssetUrl }: RenderOptions): string {
  // template 안의 내용은 화면에 붙기 전까지 이미지를 불러오지 않는다.
  const template = document.createElement("template");
  template.innerHTML = DOMPurify.sanitize(md.render(source), {
    ADD_ATTR: ["data-line"],
    // style은 앱 화면까지 바꾸고, form은 앱 화면을 다른 주소로 이동시킬 수 있다.
    FORBID_TAGS: ["style", "form"],
    SANITIZE_NAMED_PROPS: true,
  });

  if (baseDir !== null) {
    for (const img of template.content.querySelectorAll("img[src]")) {
      const path = resolveRelative(baseDir, img.getAttribute("src") ?? "");
      if (path !== null) img.setAttribute("src", toAssetUrl(path));
    }
  }

  return template.innerHTML;
}

function createMarkdownIt() {
  const instance = new MarkdownIt({
    html: true,
    linkify: true,
    highlight: (code, lang) =>
      hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : "",
  }).use(tasklist, { label: false });

  // .md는 실제 최상위 도메인이라, 끄지 않으면 README.md가 웹 링크로 바뀐다.
  instance.linkify.set({ fuzzyLink: false });

  instance.core.ruler.push("bee_block_attrs", (state) => {
    const usedSlugs = new Map<string, number>();
    state.tokens.forEach((token, i) => {
      if (token.map !== null && token.nesting >= 0 && token.type !== "inline") {
        token.attrSet("data-line", String(token.map[0]));
      }
      if (token.type === "fence") token.attrJoin("class", "hljs");
      if (token.type === "heading_open") {
        token.attrSet("id", uniqueSlug(state.tokens[i + 1]?.content ?? "", usedSlugs));
      }
    });
  });
  return instance;
}

/** GitHub와 같은 규칙이라, 문서에 이미 있는 목차 링크가 그대로 동작한다. */
function uniqueSlug(heading: string, used: Map<string, number>): string {
  const slug = heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}_\- ]/gu, "")
    .replaceAll(" ", "-");
  const count = used.get(slug) ?? 0;
  used.set(slug, count + 1);
  return count === 0 ? slug : `${slug}-${count}`;
}
