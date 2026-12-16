import { tasklist } from "@mdit/plugin-tasklist";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import MarkdownIt, { type Env, type Token } from "markdown-it";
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

/** 미리보기를 이루는 한 덩어리. 보통 문단이나 목록, 표 하나다. */
export interface Block {
  /** 원본의 몇 번째 줄에서 시작하는지(0부터). 안쪽 요소의 data-line은 여기서부터 센다. */
  line: number;
  /** 원본에서 차지하는 줄 수. 뒤에 붙은 빈 줄은 세지 않는다. 화면 밖에 있을 때 높이를 어림하는 데 쓴다. */
  lines: number;
  /** 정화된 HTML. 문서 안의 스크립트는 남지 않는다. */
  html: string;
}

/**
 * 마크다운을 덩어리로 나눠 정화된 HTML로 바꾸는 함수를 만든다.
 * 정화가 가장 오래 걸리므로, 지난번과 같은 덩어리는 지난 결과를 다시 쓴다.
 */
export function createRenderer(options: RenderOptions): (source: string) => Block[] {
  let sanitized = new Map<string, string>();

  return (source) => {
    const env: Env = {};
    const blocks = splitBlocks(md.parse(source, env), env);

    const missing = [...new Set(blocks.map((block) => block.html))].filter(
      (html) => !sanitized.has(html),
    );
    const added = sanitize(missing, options);
    missing.forEach((html, i) => sanitized.set(html, added[i]));

    // 이번에 쓴 것만 남긴다. 안 그러면 고칠 때마다 계속 쌓인다.
    sanitized = new Map(blocks.map(({ html }) => [html, sanitized.get(html)!]));
    return blocks
      .map((block) => ({ ...block, html: sanitized.get(block.html)! }))
      .filter((block) => block.html.trim() !== "");
  };
}

/** 덩어리 사이에 끼우는 표시. 문서에 우연히 같은 것이 있을 수 없게 한다. */
const SEPARATOR = `data-split-${Math.random().toString(36).slice(2)}`;

/** 덩어리를 하나씩 정화하면 느려서, 이어 붙여 한 번에 정화하고 다시 나눈다. */
function sanitize(sources: string[], { baseDir, toAssetUrl }: RenderOptions): string[] {
  if (sources.length === 0) return [];
  // template 안의 내용은 화면에 붙기 전까지 이미지를 불러오지 않는다.
  const { content } = document.createElement("template");
  content.append(
    DOMPurify.sanitize(sources.map((html) => `<hr ${SEPARATOR}>${html}`).join(""), {
      ADD_ATTR: ["data-line"],
      // style은 앱 화면까지 바꾸고, form은 앱 화면을 다른 주소로 이동시킬 수 있다.
      FORBID_TAGS: ["style", "form"],
      SANITIZE_NAMED_PROPS: true,
      RETURN_DOM_FRAGMENT: true,
    })!,
  );

  if (baseDir !== null) {
    for (const img of content.querySelectorAll("img[src]")) {
      const path = resolveRelative(baseDir, img.getAttribute("src") ?? "");
      if (path !== null) img.setAttribute("src", toAssetUrl(path));
    }
  }

  const parts: HTMLElement[] = [];
  while (content.firstChild !== null) {
    const node = content.firstChild;
    if (node instanceof Element && node.hasAttribute(SEPARATOR)) {
      node.remove();
      parts.push(content.ownerDocument.createElement("div"));
    } else {
      parts.at(-1)!.append(node);
    }
  }
  return parts.map((part) => part.innerHTML);
}

/** 따로 정화해도 문서 전체를 한 번에 정화한 것과 같아지는 자리에서만 나눈다. */
function splitBlocks(tokens: Token[], env: Env): Block[] {
  const units = splitTopLevel(tokens);
  const canSplitAfter = findSafeSplits(units, env);

  const blocks: Block[] = [];
  let group: Token[] = [];
  units.forEach((unit, i) => {
    // 긴 목록은 토큰이 수십만 개라, push(...unit)으로 한 번에 넘기면 오류가 난다.
    for (const token of unit) group.push(token);
    if (!canSplitAfter[i] && i < units.length - 1) return;
    const line = group[0].map![0];
    let end = line;
    for (const token of group) {
      // 목록은 뒤따르는 빈 줄까지 제 범위로 잡아서, 끝은 안쪽 내용으로 정한다.
      if (token.map !== null && !LIST_TYPES.has(token.type)) end = Math.max(end, token.map[1]);
      if (token.map !== null && token.nesting >= 0 && token.type !== "inline") {
        token.attrSet("data-line", String(token.map[0] - line));
      }
    }
    blocks.push({ line, lines: end - line, html: md.renderer.render(group, md.options, env) });
    group = [];
  });
  return blocks;
}

const LIST_TYPES = new Set(["bullet_list_open", "ordered_list_open", "list_item_open"]);

function splitTopLevel(tokens: Token[]): Token[][] {
  const units: Token[][] = [];
  let start = 0;
  let depth = 0;
  tokens.forEach((token, i) => {
    depth += token.nesting;
    if (depth > 0) return;
    units.push(tokens.slice(start, i + 1));
    start = i + 1;
  });
  return units;
}

/**
 * 각 단위 뒤에서 나눠도 되는지. `<details>`처럼 문서에 직접 쓴 HTML이 아직 열려 있으면 안 된다.
 * 무엇이 열려 있는지는 브라우저만 정확히 알아서, 뒤에 표시를 넣고 맨 바깥에 놓이는지 본다.
 */
function findSafeSplits(units: Token[][], env: Env): boolean[] {
  const hasHtml = units.map((unit) =>
    unit.some(
      (token) =>
        token.type === "html_block" || token.children?.some((child) => child.type === "html_inline"),
    ),
  );
  if (!hasHtml.includes(true)) return units.map(() => true);

  let probe = "<body>";
  units.forEach((unit, i) => {
    if (hasHtml[i]) probe += md.renderer.render(unit, md.options, env);
    // 마크다운이 만든 태그는 짝이 맞지만, 열려 있던 <p>를 닫을 수는 있다. 그 일은 바로 뒤의 하나면 된다.
    else if (i > 0 && hasHtml[i - 1]) probe += emptyCopy(unit[0]);
    else return;
    // template은 열린 표를, span은 열린 글자 모양을 찾아낸다. 둘 다 열린 것을 닫지 않는다.
    probe += `<template ${SEPARATOR}="${i}"></template><span ${SEPARATOR}="${i}"></span>`;
  });

  const { body } = new DOMParser().parseFromString(probe, "text/html");
  const outermost = new Map<number, number>();
  for (const mark of body.children) {
    const index = mark.getAttribute(SEPARATOR);
    if (index !== null) outermost.set(Number(index), (outermost.get(Number(index)) ?? 0) + 1);
  }

  let safe = true;
  return units.map((_, i) => {
    if (hasHtml[i] || (i > 0 && hasHtml[i - 1])) safe = outermost.get(i) === 2;
    return safe;
  });
}

function emptyCopy({ tag }: Token): string {
  const name = tag === "code" ? "pre" : tag;
  return `<${name}></${name}>`;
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
