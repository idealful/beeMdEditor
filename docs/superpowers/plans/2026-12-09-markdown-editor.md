# beeMdEditor 마크다운 에디터 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 왼쪽 원본 편집 + 오른쪽 실시간 미리보기를 가진 가벼운 Windows용 마크다운 에디터를 만든다.

**Architecture:** Tauri 2 앱. 화면은 React + TypeScript(Vite), 원본 편집은 CodeMirror 6, 미리보기는 markdown-it → DOMPurify 정화 → HTML. 파일 읽기/쓰기와 창 생성은 직접 만든 Rust 명령으로 처리한다(fs 플러그인의 경로 범위 제약을 피하려고). 로직은 순수 함수로 떼어내 Vitest / `cargo test`로 검증하고, 화면 연결은 수동 점검표로 확인한다.

**Tech Stack:** Tauri 2, Rust(stable, MSVC), React 19, TypeScript, Vite, pnpm, CodeMirror 6(`codemirror`, `@codemirror/lang-markdown`, `@codemirror/language-data`), markdown-it, `@mdit/plugin-tasklist`, highlight.js, DOMPurify, Vitest + jsdom, oxlint, `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-opener`, `tauri-plugin-single-instance`

**Spec:** `docs/superpowers/specs/2026-12-09-markdown-editor-design.md`

## Global Constraints

- 앱 이름 `beeMdEditor`, 식별자 `dev.bee.mdeditor`
- 창 제목 형식: `beeMdEditor - <파일명>` / 저장 안 한 변경이 있으면 끝에 ` ●` / 새 문서는 파일명 자리에 `제목 없음`
- 앱 단축키(포커스 위치와 무관하게 동작): Ctrl+N 새 창 / Ctrl+O 열기 / Ctrl+S 저장 / Ctrl+Shift+S 다른 이름으로 저장 / Ctrl+W 창 닫기(저장 안 했으면 확인) / Ctrl+F 찾기 / Ctrl+H 바꾸기 / Ctrl+G 줄 이동
- 편집 단축키는 CodeMirror 기본을 그대로 쓴다(Ctrl+Z/Y, F3/Shift+F3, Alt+↑↓, Shift+Alt+↑↓, Ctrl+Shift+K, Ctrl+D). 단, CodeMirror 기본의 Ctrl+G(다음 찾기)는 줄 이동으로 바꾼다.
- **WebView2 브라우저 단축키(F5, Ctrl+R, Ctrl+P 등)는 모든 창에서 끈다** — `browserAcceleratorKeys: false`. 새로고침되면 저장 안 한 글이 사라진다.
- 서식 단축키(Ctrl+B/Ctrl+I)는 만들지 않는다.
- 열기/저장 대화상자 필터: `Markdown` = `md`, `markdown` / `모든 파일` = `*`
- 미리보기 HTML은 항상 DOMPurify를 거친다. 문서 안 스크립트는 절대 실행되지 않는다.
- 미리보기 안의 링크 클릭으로 앱 화면이 다른 페이지로 넘어가면 안 된다.
- 저장은 UTF-8. 연 파일의 줄바꿈(CRLF/LF)과 BOM 여부를 그대로 유지한다. 새 문서는 LF, BOM 없음.
- 상태 표시줄 형식: `길이: 58,724   줄: 946 │ 줄: 23   열: 12   위치: 1,427 │ Unix (LF) │ UTF-8`
  - 숫자는 천 단위 쉼표(`ko-KR`). 줄/열/위치는 1부터. 길이와 위치는 디스크 기준(CRLF = 2글자).
  - 줄바꿈 표기: `Unix (LF)` / `Windows (CR LF)`. 인코딩 표기: `UTF-8` / `UTF-8 BOM`.
  - INS/OVR 표시 없음. 줄바꿈/인코딩은 표시만 하고 클릭 동작 없음.
- 배포물: NSIS 설치판 + 설치 없이 실행되는 `src-tauri/target/release/beeMdEditor.exe`
- `.md`, `.markdown` 연결프로그램 등록(설치판)
- 탭/폴더 트리/플러그인/설정 화면/내보내기/수식/Mermaid/자동 업데이트는 만들지 않는다.
- UI 문구는 한국어

## Review Focus

1. **CRLF 파일** — Windows에서 만든 `.md`는 대부분 CRLF다. CodeMirror는 내부에서 `\n`으로 바꾸므로, 그대로 저장하면 파일 전체 줄바꿈이 바뀐다. 원래 줄바꿈으로 되돌려 저장해야 한다. (Task 2)
2. **UTF-8이 아닌 파일(CP949 등)** — 깨진 글자로 열었다가 저장하면 원본이 망가진다. 열기 단계에서 한국어 오류로 거부해야 한다. (Task 5)
3. **UTF-8 BOM 파일** — BOM이 편집기 첫 글자로 보이면 안 되고, 저장할 때 BOM이 사라져도 안 된다. (Task 2, 5)
4. **악성 HTML이 든 문서** — `<script>`, `onerror=`, `javascript:` 링크, `<iframe>`이 모두 제거돼야 한다. (Task 3)
5. **미리보기 링크 클릭** — `http(s)` 링크는 기본 브라우저로 열고, `#제목` 링크는 미리보기 안에서 이동하고, 나머지는 무시한다. 앱 화면이 바뀌면 안 된다. (Task 3)

---

## 파일 구조

```
beeMdEditor/
├─ package.json / vite.config.ts / tsconfig.json / index.html / .oxlintrc.json
├─ src/
│  ├─ main.tsx                     React 진입점
│  ├─ App.tsx                      화면 조립: 도구줄 + 좌우 분할 + 단축키
│  ├─ App.css                      레이아웃, 라이트/다크 테마
│  ├─ StatusBar.tsx                아래쪽 상태 표시줄
│  ├─ editor/MarkdownEditor.tsx    CodeMirror 래퍼
│  ├─ preview/
│  │  ├─ renderMarkdown.ts         마크다운 → 정화된 HTML
│  │  ├─ links.ts                  링크 분류
│  │  ├─ scrollSync.ts             줄 ↔ 미리보기 위치 계산
│  │  ├─ Preview.tsx               미리보기 패널
│  │  └─ preview.css               미리보기 본문 스타일(VS Code 비슷하게)
│  ├─ file/
│  │  ├─ paths.ts                  경로 계산(순수 함수)
│  │  ├─ eol.ts                    줄바꿈 감지/복원
│  │  ├─ documentState.ts          문서 상태 + 제목 계산
│  │  ├─ statusInfo.ts             상태 표시줄 값 계산
│  │  ├─ fileActions.ts            열기/저장/새 창 흐름(의존성 주입)
│  │  └─ tauriDeps.ts              fileActions에 넣을 실제 Tauri 구현
│  └─ test/                        각 모듈의 *.test.ts
└─ src-tauri/
   ├─ tauri.conf.json / Cargo.toml / capabilities/default.json
   └─ src/
      ├─ main.rs                   lib::run() 호출만
      ├─ lib.rs                    플러그인 등록, 명령 등록, 시작 인자 처리
      ├─ text_file.rs              UTF-8 읽기/쓰기 + 테스트
      └─ windows.rs                창 생성, 창별 시작 파일 보관 + 테스트
```

---

### Task 1: 프로젝트 뼈대

**Files:**
- Create: 위 구조의 설정 파일 전부, `src/main.tsx`, `src/App.tsx`(빈 화면), `src-tauri/` 기본 구성
- Modify: `README.md`, `.gitignore`

**Interfaces:**
- Produces: `pnpm test`(= `vitest run`), `pnpm lint`(= `oxlint src`), `pnpm typecheck`(= `tsc --noEmit`), `pnpm tauri dev`, `pnpm tauri build`

- [ ] **Step 1: 준비물 확인**

Run: `rustc --version; cargo --version; pnpm --version`
Expected: 셋 다 버전 출력. 실패하면 멈추고 보고(Rust/C++ 빌드도구 미설치).

- [ ] **Step 2: Tauri 2 React-TS 템플릿 생성**

빈 임시 폴더에서 `pnpm create tauri-app`을 React + TypeScript + pnpm 조합으로 실행하고, 결과를 저장소 루트로 옮긴다(기존 `LICENSE`, `docs/` 유지). 템플릿의 예제 `greet` 명령과 예제 화면은 지운다.

- [ ] **Step 3: 설정값 반영**

`tauri.conf.json`: `productName` = `beeMdEditor`, `identifier` = `dev.bee.mdeditor`, 첫 창 label `main`, 제목 `beeMdEditor - 제목 없음`, 크기 1200×800, `browserAcceleratorKeys` = `false`, `bundle.targets` = `["nsis"]`. 나머지는 Task 5, 8에서 채운다.

- [ ] **Step 4: 개발 도구 추가**

`pnpm add -D vitest jsdom oxlint`. `vite.config.ts`의 `test.environment` = `jsdom`. 스크립트 `test`, `lint`, `typecheck` 추가. `src/test/smoke.test.ts`에 `expect(1 + 1).toBe(2)` 한 개.

- [ ] **Step 5: 확인**

Run: `pnpm test; pnpm lint; pnpm typecheck; cargo check --manifest-path src-tauri/Cargo.toml`
Expected: 모두 통과
Run: `pnpm tauri dev`
Expected: `beeMdEditor - 제목 없음` 창이 뜬다(빈 화면). F5, Ctrl+R을 눌러도 새로고침되지 않는다.

- [ ] **Step 6: 커밋**

```bash
git add -A
git commit -m "chore: Tauri 2 + React 프로젝트 뼈대"
```

---

### Task 2: 경로 / 줄바꿈 / 문서 상태 / 상태 표시줄 값 (순수 로직)

**Files:**
- Create: `src/file/paths.ts`, `src/file/eol.ts`, `src/file/documentState.ts`, `src/file/statusInfo.ts`
- Test: `src/test/paths.test.ts`, `src/test/eol.test.ts`, `src/test/documentState.test.ts`, `src/test/statusInfo.test.ts`

**Interfaces:**
- Produces:
  - `fileName(path: string): string`
  - `dirName(path: string): string`
  - `resolveRelative(baseDir: string, href: string): string | null` — `http:`, `https:`, `data:`, `mailto:`, `#…`, 이미 절대경로(`C:\…`, `\\…`)면 `null`. 상대경로는 `%xx` 디코드 후 `\` 구분자로 정규화한 절대경로.
  - `type Eol = "\r\n" | "\n"`
  - `detectEol(text: string): Eol` — 첫 줄바꿈 기준, 없으면 `"\n"`
  - `toLf(text: string): string`, `withEol(text: string, eol: Eol): string`
  - `interface DocumentState { path: string | null; savedText: string; text: string; eol: Eol; bom: boolean }`
  - `newDocument(): DocumentState` — `eol: "\n"`, `bom: false`
  - `loadedDocument(path: string, rawText: string, bom: boolean): DocumentState` — `eol = detectEol(raw)`, `text = savedText = toLf(raw)`
  - `isDirty(doc: DocumentState): boolean`
  - `windowTitle(doc: DocumentState): string`
  - `textForDisk(doc: DocumentState): string` — `withEol(doc.text, doc.eol)` (BOM은 Rust 쪽 쓰기에서 붙인다)
  - `documentStats(doc: DocumentState): { length: number; lines: number }` — `length` = `textForDisk(doc).length`, `lines` = LF 개수 + 1
  - `cursorInfo(text: string, offset: number, eol: Eol): { line: number; column: number; position: number }` — `text`는 LF 기준, `offset`은 0부터. 결과는 1부터, `position`은 CRLF를 2글자로 센 디스크 위치
  - `eolLabel(eol: Eol): string`, `encodingLabel(bom: boolean): string`
  - `formatCount(n: number): string` — `ko-KR` 천 단위 쉼표

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
// paths.test.ts
expect(fileName("C:\\docs\\code-tour.md")).toBe("code-tour.md");
expect(dirName("C:\\docs\\code-tour.md")).toBe("C:\\docs");
expect(resolveRelative("C:\\docs\\guide", "../img/a.png")).toBe("C:\\docs\\img\\a.png");
expect(resolveRelative("C:\\docs", "img/my%20pic.png")).toBe("C:\\docs\\img\\my pic.png");
expect(resolveRelative("C:\\docs", "./a.png")).toBe("C:\\docs\\a.png");
for (const h of ["https://x.com/a.png", "http://x", "data:image/png;base64,AA", "#intro", "mailto:a@b.c", "D:\\x.png"])
  expect(resolveRelative("C:\\docs", h)).toBeNull();

// eol.test.ts
expect(detectEol("a\r\nb\r\n")).toBe("\r\n");
expect(detectEol("a\nb")).toBe("\n");
expect(detectEol("one line")).toBe("\n");
expect(toLf("a\r\nb")).toBe("a\nb");
expect(withEol("a\nb\n", "\r\n")).toBe("a\r\nb\r\n");

// documentState.test.ts
const d = loadedDocument("C:\\docs\\code-tour.md", "# 제목\r\n본문\r\n", false);
expect(d.text).toBe("# 제목\n본문\n");
expect(isDirty(d)).toBe(false);
expect(windowTitle(d)).toBe("beeMdEditor - code-tour.md");
const edited = { ...d, text: d.text + "추가" };
expect(isDirty(edited)).toBe(true);
expect(windowTitle(edited)).toBe("beeMdEditor - code-tour.md ●");
expect(textForDisk(edited)).toBe("# 제목\r\n본문\r\n추가");
expect(windowTitle(newDocument())).toBe("beeMdEditor - 제목 없음");
expect(isDirty(newDocument())).toBe(false);
expect(loadedDocument("C:\\a.md", "x", true).bom).toBe(true);

// statusInfo.test.ts
expect(documentStats(loadedDocument("C:\\a.md", "ab\r\ncd\r\n", false))).toEqual({ length: 8, lines: 3 });
expect(documentStats(newDocument())).toEqual({ length: 0, lines: 1 });
expect(cursorInfo("ab\ncd", 4, "\n")).toEqual({ line: 2, column: 2, position: 5 });
expect(cursorInfo("ab\ncd", 4, "\r\n")).toEqual({ line: 2, column: 2, position: 6 });
expect(cursorInfo("", 0, "\n")).toEqual({ line: 1, column: 1, position: 1 });
expect(cursorInfo("ab", 2, "\n")).toEqual({ line: 1, column: 3, position: 3 }); // 줄 끝
expect(eolLabel("\n")).toBe("Unix (LF)");
expect(eolLabel("\r\n")).toBe("Windows (CR LF)");
expect(encodingLabel(false)).toBe("UTF-8");
expect(encodingLabel(true)).toBe("UTF-8 BOM");
expect(formatCount(58724)).toBe("58,724");
```

- [ ] **Step 2: 실패 확인** — Run: `pnpm test` / Expected: 모듈 없음으로 FAIL
- [ ] **Step 3: 네 파일 구현** — 위 시그니처 그대로. 외부 라이브러리 없이. `cursorInfo`는 키 입력마다 불리므로 `offset` 앞부분만 훑는다.
- [ ] **Step 4: 통과 확인** — Run: `pnpm test` / Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 경로/줄바꿈/문서 상태/상태 표시줄 로직"`

---

### Task 3: 마크다운 렌더링과 링크 분류

**Files:**
- Create: `src/preview/renderMarkdown.ts`, `src/preview/links.ts`
- Test: `src/test/renderMarkdown.test.ts`, `src/test/links.test.ts`

**Interfaces:**
- Consumes: `resolveRelative` (Task 2)
- Produces:
  - `interface RenderOptions { baseDir: string | null; toAssetUrl: (absPath: string) => string }`
  - `renderMarkdown(source: string, opts: RenderOptions): string` — 정화된 HTML
  - `type LinkAction = { kind: "external"; url: string } | { kind: "anchor"; id: string } | { kind: "file"; path: string } | { kind: "ignore" }`
  - `classifyLink(href: string | null, baseDir: string | null): LinkAction` — 상대 경로 `.md`/`.markdown` 링크는 `baseDir` 기준 절대경로의 `file`(새 창으로 연다). `baseDir`이 없거나 다른 확장자면 `ignore`.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const opts = { baseDir: "C:\\docs", toAssetUrl: (p: string) => `asset://${p}` };
const r = (s: string) => renderMarkdown(s, opts);

// GFM
expect(r("| a | b |\n|---|---|\n| 1 | 2 |")).toContain("<table");
expect(r("~~취소~~")).toMatch(/<s>취소<\/s>/);
expect(r("- [x] 완료\n- [ ] 할일")).toMatch(/type="checkbox"[^>]*checked/);
expect(r("```ts\nconst a = 1\n```")).toContain('class="hljs');
// 스크롤 동기화용 줄 번호 (0부터)
expect(r("# 제목\n\n본문")).toMatch(/<h1[^>]*data-line="0"/);
expect(r("# 제목\n\n본문")).toMatch(/<p[^>]*data-line="2"/);
// 이미지 경로
expect(r("![x](img/a.png)")).toContain('src="asset://C:\\docs\\img\\a.png"');
expect(r("![x](https://x.com/a.png)")).toContain('src="https://x.com/a.png"');
expect(renderMarkdown("![x](img/a.png)", { ...opts, baseDir: null })).toContain('src="img/a.png"');
// 정화 (Review Focus 4)
const evil = r('<script>alert(1)</script><img src=x onerror="alert(1)"><iframe src="https://x"></iframe>[a](javascript:alert(1))');
expect(evil).not.toMatch(/<script|onerror|<iframe|javascript:/i);
// 허용되는 HTML은 유지
expect(r("<details><summary>열기</summary>내용</details>")).toContain("<details>");

// links.test.ts (Review Focus 5)
const B = "C:\\docs";
expect(classifyLink("https://tauri.app", B)).toEqual({ kind: "external", url: "https://tauri.app" });
expect(classifyLink("http://a.b", B)).toEqual({ kind: "external", url: "http://a.b" });
expect(classifyLink("#코드-투어", B)).toEqual({ kind: "anchor", id: "코드-투어" });
expect(classifyLink("#%EC%BD%94%EB%93%9C", B)).toEqual({ kind: "anchor", id: "코드" });
expect(classifyLink("specs/design.md", B)).toEqual({ kind: "file", path: "C:\\docs\\specs\\design.md" });
expect(classifyLink("specs/design.md", null)).toEqual({ kind: "ignore" });
for (const h of ["a.pdf", "file:///C:/a", "javascript:x", "", null])
  expect(classifyLink(h, B)).toEqual({ kind: "ignore" });
```

- [ ] **Step 2: 실패 확인** — Run: `pnpm test` / Expected: FAIL

- [ ] **Step 3: 구현**

`pnpm add markdown-it @mdit/plugin-tasklist highlight.js dompurify` (+ 필요한 `@types/*`).
- markdown-it 옵션: `html: true`, `linkify: true`, `typographer: false`. 표/취소선은 기본 내장, 체크리스트는 `tasklist`.
- `highlight` 옵션에서 highlight.js로 언어가 있으면 강조, 없으면 이스케이프만.
- 블록 여는 토큰 중 `map`이 있는 것에 `data-line = map[0]` 부여(core 규칙 하나로 처리).
- 제목에 `id` 부여: 텍스트를 소문자화, 공백 → `-`, 한글 유지. `#제목` 링크가 동작하도록.
- 이미지 렌더 규칙에서 `resolveRelative` 결과가 있으면 `toAssetUrl`로 바꾼다.
- 마지막에 `DOMPurify.sanitize(html, { ADD_ATTR: ["data-line"] })`.

- [ ] **Step 4: 통과 확인** — Run: `pnpm test` / Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 마크다운 렌더링과 링크 분류"`

---

### Task 4: 스크롤 동기화 계산

**Files:**
- Create: `src/preview/scrollSync.ts`
- Test: `src/test/scrollSync.test.ts`

**Interfaces:**
- Produces:
  - `interface Anchor { line: number; top: number }` — `line` 오름차순 정렬된 배열로 받는다
  - `previewTopForLine(line: number, anchors: Anchor[]): number`
  - `lineForPreviewTop(top: number, anchors: Anchor[]): number`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const a = [{ line: 0, top: 0 }, { line: 10, top: 200 }, { line: 20, top: 600 }];
expect(previewTopForLine(0, a)).toBe(0);
expect(previewTopForLine(5, a)).toBe(100);   // 두 기준점 사이 선형 보간
expect(previewTopForLine(15, a)).toBe(400);
expect(previewTopForLine(25, a)).toBe(600);  // 마지막 이후는 마지막 값
expect(previewTopForLine(3, [])).toBe(0);
expect(lineForPreviewTop(100, a)).toBe(5);
expect(lineForPreviewTop(400, a)).toBe(15);
expect(lineForPreviewTop(9999, a)).toBe(20);
expect(previewTopForLine(5, [{ line: 5, top: 50 }, { line: 5, top: 80 }])).toBe(50); // 같은 줄 중복은 첫 값
```

- [ ] **Step 2: 실패 확인** — Run: `pnpm test` / Expected: FAIL
- [ ] **Step 3: 구현** — 이진 탐색으로 앞뒤 기준점을 찾고 선형 보간. 분모 0이면 앞 기준점 값.
- [ ] **Step 4: 통과 확인** — Run: `pnpm test` / Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 스크롤 동기화 계산"`

---

### Task 5: Rust 쪽 — 파일 읽기/쓰기, 창 생성, 시작 인자

**Files:**
- Create: `src-tauri/src/text_file.rs`, `src-tauri/src/windows.rs`
- Modify: `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/default.json`, `src-tauri/tauri.conf.json`

**Interfaces:**
- Produces (JS에서 `invoke`로 호출, 인자 이름은 camelCase로 넘어감):
  - `read_text_file(path: String) -> Result<TextFile, String>` — `TextFile { text: String, bom: bool }`(serde, JS에서 `{ text, bom }`). 성공 시 해당 파일의 폴더를 asset 범위에 추가
  - `write_text_file(path: String, contents: String, bom: bool) -> Result<(), String>` — `bom`이면 `EF BB BF`를 앞에 붙여 쓴다
  - `open_window(path: Option<String>) -> Result<(), String>` — label `doc-<증가번호>`로 새 창
  - `take_startup_file() -> Option<String>` — 호출한 창에 배정된 시작 파일을 한 번만 돌려준다
- Rust 내부 순수 함수(테스트 대상):
  - `text_file::decode(bytes: &[u8]) -> Result<TextFile, String>`
  - `text_file::encode(text: &str, bom: bool) -> Vec<u8>`
  - `windows::StartupFiles` — `assign(label: &str, path: String)`, `take(label: &str) -> Option<String>`
  - `windows::file_arg(args: &[String]) -> Option<String>` — 실행파일 뒤 첫 인자 중 `-`로 시작하지 않는 것

- [ ] **Step 1: 실패하는 Rust 테스트 작성**

```rust
// text_file.rs
assert_eq!(decode("# 제목".as_bytes()).unwrap(), TextFile { text: "# 제목".into(), bom: false });
assert_eq!(decode(b"\xEF\xBB\xBF# a").unwrap(), TextFile { text: "# a".into(), bom: true }); // Review Focus 3
assert_eq!(encode("# a", true), b"\xEF\xBB\xBF# a".to_vec());
assert_eq!(encode("# a", false), b"# a".to_vec());
let err = decode(&[0xC7, 0xD1, 0xB1, 0xDB]).unwrap_err();             // CP949 "한글", Review Focus 2
assert!(err.contains("UTF-8"));
// windows.rs
let s = StartupFiles::default();
s.assign("doc-1", "C:\\a.md".into());
assert_eq!(s.take("doc-1"), Some("C:\\a.md".into()));
assert_eq!(s.take("doc-1"), None);
assert_eq!(file_arg(&["beeMdEditor.exe".into(), "C:\\a.md".into()]), Some("C:\\a.md".into()));
assert_eq!(file_arg(&["beeMdEditor.exe".into()]), None);
assert_eq!(file_arg(&["beeMdEditor.exe".into(), "--flag".into()]), None);
```

- [ ] **Step 2: 실패 확인** — Run: `cargo test --manifest-path src-tauri/Cargo.toml` / Expected: FAIL

- [ ] **Step 3: 구현**

- `decode` 오류 문구: `"UTF-8 문서가 아닙니다. 다른 인코딩(예: CP949)으로 저장된 파일은 열 수 없습니다."`
- `read_text_file`: `std::fs::read` → `decode` → `app.asset_protocol_scope().allow_directory(parent, true)`.
- `StartupFiles`는 `Mutex<HashMap<String, String>>`, `app.manage()`로 등록.
- `open_window`: `WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))`, 제목 `beeMdEditor - 제목 없음`, 1200×800, 브라우저 단축키 끔(첫 창의 `browserAcceleratorKeys: false`와 같은 효과를 내는 빌더 옵션을 문서에서 확인해 사용). path가 있으면 생성 전에 `assign`.
- `take_startup_file`: 인자로 받은 `WebviewWindow`의 label로 `take`.
- 시작 시: `setup`에서 `file_arg(std::env::args())`가 있으면 `main`에 `assign`.
- 이미 실행 중일 때: `tauri_plugin_single_instance::init(|app, args, _cwd| …)`를 **첫 번째 플러그인**으로 등록. `file_arg(args)`가 있으면 그 파일로 `open_window`, 없으면 빈 새 창.
- 플러그인: `tauri-plugin-dialog`, `tauri-plugin-opener` 추가(`pnpm tauri add dialog`, `pnpm tauri add opener`).
- `tauri.conf.json`: `app.security.assetProtocol.enable = true`, `scope = []`(실행 중에 폴더 단위로만 허용). CSP: `default-src 'self'; img-src 'self' asset: http://asset.localhost https: data:; style-src 'self' 'unsafe-inline'`.
- `capabilities/default.json`: `windows: ["main", "doc-*"]`, 권한 `core:default`, `core:window:allow-set-title`, `core:window:allow-close`, `core:window:allow-destroy`, `dialog:default`, `opener:allow-open-url`.

- [ ] **Step 4: 통과 확인** — Run: `cargo test --manifest-path src-tauri/Cargo.toml` / Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 파일 입출력/창 생성 Rust 명령"`

---

### Task 6: 열기/저장/새 창 흐름

**Files:**
- Create: `src/file/fileActions.ts`, `src/file/tauriDeps.ts`
- Test: `src/test/fileActions.test.ts`

**Interfaces:**
- Consumes: `DocumentState`, `loadedDocument`, `isDirty`, `textForDisk` (Task 2), Task 5의 Rust 명령
- Produces:
  ```ts
  interface FileDeps {
    pickOpenPath(): Promise<string | null>;
    pickSavePath(suggestedName: string): Promise<string | null>;
    readText(path: string): Promise<{ text: string; bom: boolean }>;
    writeText(path: string, text: string, bom: boolean): Promise<void>;
    confirmDiscard(): Promise<boolean>;   // "저장하지 않은 변경이 있습니다. 버리고 계속할까요?"
    showError(message: string): Promise<void>;
    openWindow(path: string | null): Promise<void>;
  }
  openFile(doc: DocumentState, deps: FileDeps, path?: string): Promise<DocumentState | null>
  saveFile(doc: DocumentState, deps: FileDeps, opts?: { saveAs?: boolean }): Promise<DocumentState | null>
  newWindow(deps: FileDeps, path?: string): Promise<void>
  ```
  `null`은 "사용자가 취소했거나 실패해서 상태 변화 없음".
  `tauriDeps.ts`의 `tauriDeps: FileDeps`는 dialog 플러그인(`open`/`save`/`ask`/`message`)과 `invoke`로 구현. 필터는 Global Constraints 값.

- [ ] **Step 1: 실패하는 테스트 작성** (가짜 `FileDeps`로)

```ts
// 열기
it("깨끗한 문서에서 열면 확인 없이 연다")            // confirmDiscard 호출 0회, 결과.path === 고른 경로
it("수정 중인 문서에서 열면 확인하고, 거절하면 null") // readText 호출 0회
it("경로를 직접 주면 대화상자를 띄우지 않는다")       // 끌어다 놓기용, pickOpenPath 호출 0회
it("읽기 실패하면 오류를 보여주고 null")             // showError("UTF-8 문서가 아닙니다…") 1회
// 저장
it("경로가 있으면 그 경로에 줄바꿈을 복원해 저장")     // writeText("C:\\a.md", "x\r\ny", false) — eol CRLF 문서
it("BOM 문서는 BOM을 유지해 저장")                     // readText가 bom: true → writeText(..., true)
it("경로가 없으면 다른 이름으로 저장 대화상자")         // pickSavePath("제목 없음.md")
it("저장 대화상자 취소 시 쓰지 않고 null")
it("saveAs면 경로가 있어도 대화상자를 띄운다")          // pickSavePath("a.md")
it("저장 후에는 isDirty가 false, path가 새 경로")
it("쓰기 실패하면 오류를 보여주고 null")
// 새 창
it("newWindow는 openWindow에 경로를 그대로 넘긴다")     // path 없으면 null
```

- [ ] **Step 2: 실패 확인** — Run: `pnpm test` / Expected: FAIL
- [ ] **Step 3: `fileActions.ts`, `tauriDeps.ts` 구현** — `fileActions.ts`는 Tauri를 import하지 않는다.
- [ ] **Step 4: 통과 확인** — Run: `pnpm test; pnpm typecheck` / Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: 열기/저장/새 창 흐름"`

---

### Task 7: 화면 — 편집기, 미리보기, 상태 표시줄, 단축키, 조립

**Files:**
- Create: `src/editor/MarkdownEditor.tsx`, `src/preview/Preview.tsx`, `src/preview/preview.css`, `src/StatusBar.tsx`, `src/shortcuts.ts`, `src/App.css`
- Modify: `src/App.tsx`
- Test: `src/test/Preview.test.tsx`, `src/test/StatusBar.test.tsx` (`@testing-library/react`), `src/test/shortcuts.test.ts`

**Interfaces:**
- Consumes: Task 2, 3, 4, 6 전부
- Produces:
  - `<MarkdownEditor value onChange onTopLineChange onCursorChange ref>` — ref 핸들 `{ scrollToLine(line: number): void }`. `onTopLineChange(line)`은 사용자가 스크롤할 때 화면 맨 위 줄(0부터). `onCursorChange(offset)`은 선택 영역의 `head`가 바뀔 때(0부터).
  - `<StatusBar doc: DocumentState cursorOffset: number>` — Global Constraints의 형식 그대로 표시.
  - `type AppAction = "newWindow" | "open" | "save" | "saveAs" | "close" | "find" | "replace" | "gotoLine"`
  - `shortcutAction(e: { code: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): AppAction | null` — **`key`가 아니라 `code`(물리 키)로 판별한다.** 한글 입력 상태에서는 Ctrl+S의 `key`가 `ㄴ`으로 올 수 있다.
  - 편집기 ref 핸들에 `runSearch(kind: "find" | "replace" | "gotoLine"): void` 추가 — 편집기에 포커스를 주고 해당 패널을 연다.
  - `<Preview html onTopLineChange ref onLink>` — ref 핸들 `{ scrollToLine(line: number): void }`. `[data-line]` 요소에서 `Anchor[]`를 만들어 Task 4 함수로 계산.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
it("링크 클릭 시 기본 이동을 막고 onLink에 분류 결과를 넘긴다")
// html='<a href="https://x.com">x</a>' 렌더 → 클릭 → event.defaultPrevented === true,
// onLink 호출 인자 { kind: "external", url: "https://x.com" }
it("#앵커 링크는 미리보기 안의 해당 id로 스크롤한다")  // scrollIntoView 목(mock) 호출 확인

// StatusBar.test.tsx
it("CRLF 문서의 상태를 Notepad++ 형식으로 보여준다")
// doc = loadedDocument("C:\\a.md", "ab\r\ncd", false), cursorOffset = 4
// 화면 텍스트에 "길이: 6", "줄: 2", "줄: 2", "열: 2", "위치: 6", "Windows (CR LF)", "UTF-8" 포함
it("BOM 문서는 UTF-8 BOM으로 표시한다")

// shortcuts.test.ts
const k = (code: string, mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) =>
  shortcutAction({ code, ctrlKey: false, shiftKey: false, altKey: false, ...mods });
expect(k("KeyN", { ctrlKey: true })).toBe("newWindow");
expect(k("KeyO", { ctrlKey: true })).toBe("open");
expect(k("KeyS", { ctrlKey: true })).toBe("save");
expect(k("KeyS", { ctrlKey: true, shiftKey: true })).toBe("saveAs");
expect(k("KeyW", { ctrlKey: true })).toBe("close");
expect(k("KeyF", { ctrlKey: true })).toBe("find");
expect(k("KeyH", { ctrlKey: true })).toBe("replace");
expect(k("KeyG", { ctrlKey: true })).toBe("gotoLine");
expect(k("KeyO", { ctrlKey: true, shiftKey: true })).toBeNull();
expect(k("KeyS")).toBeNull();
expect(k("KeyS", { ctrlKey: true, altKey: true })).toBeNull();
```

- [ ] **Step 2: 실패 확인** — Run: `pnpm test` / Expected: FAIL

- [ ] **Step 3: 구현**

`pnpm add codemirror @codemirror/lang-markdown @codemirror/language-data` / `pnpm add -D @testing-library/react`
- 편집기: `basicSetup` + `markdown({ codeLanguages: languages })` + `EditorView.lineWrapping`. 맨 위 줄은 `view.lineBlockAtHeight(view.scrollDOM.scrollTop)`으로. 외부에서 `value`가 바뀌면(파일 열기) 문서 전체를 교체한다. 사용자 입력 중 되먹임 루프가 생기지 않게 한다.
- 미리보기: `dangerouslySetInnerHTML`로 정화된 HTML. 클릭은 컨테이너에서 위임 처리. `external`은 `@tauri-apps/plugin-opener`의 `openUrl`로, `file`은 `newWindow(deps, path)`로 연다.
- 스크롤 동기화: 양쪽 중 **사용자가 마지막으로 스크롤한 쪽**만 상대를 움직인다. 반대쪽 스크롤 이벤트는 프로그램이 일으킨 것이면 무시해서 핑퐁을 막는다.
- App: 도구줄(새 창 / 열기 / 저장) + 좌우 분할(가운데 경계선 드래그, 비율 20~80%) + 맨 아래 상태 표시줄. 파일을 열면 커서 위치는 0으로 돌린다.
- 단축키: `window`의 `keydown`을 **캡처 단계**에서 받아 `shortcutAction`이 값을 주면 `preventDefault` 후 실행. 그래서 미리보기에 포커스가 있어도 동작한다. `close`는 `getCurrentWindow().close()`를 불러 닫기 확인 흐름을 그대로 탄다. CodeMirror 키맵에서 Ctrl+G를 `gotoLine`으로 덮어쓰고, 바꾸기는 `openSearchPanel`(같은 패널의 바꾸기 칸에 포커스). 문서 상태가 바뀔 때마다 `getCurrentWindow().setTitle(windowTitle(doc))`.
- 시작할 때 `invoke("take_startup_file")` 결과가 있으면 `openFile`.
- 끌어다 놓기: `getCurrentWebview().onDragDropEvent`의 `drop`에서 첫 번째 `.md`/`.markdown` 경로를 `openFile(doc, deps, path)`.
- 닫기 확인: `getCurrentWindow().onCloseRequested`에서 `isDirty`면 `confirmDiscard`, 거절 시 `event.preventDefault()`.
- 미리보기 이미지: `convertFileSrc`를 `toAssetUrl`로 넘긴다. `baseDir` = `dirName(doc.path)`.
- 렌더링은 입력 후 100ms 지연(debounce).
- 테마: `prefers-color-scheme`로 라이트/다크. 미리보기 스타일은 VS Code 마크다운 미리보기와 비슷하게(본문 최대 폭, 표 테두리, 코드 배경).

- [ ] **Step 4: 통과 확인** — Run: `pnpm test; pnpm lint; pnpm typecheck` / Expected: PASS
- [ ] **Step 5: 실제 앱 점검** — Run: `pnpm tauri dev`. 확인 항목:
  - 입력하면 오른쪽 미리보기가 바로 바뀐다
  - 표 / 체크리스트 / 코드 블록이 보인다
  - 왼쪽을 스크롤하면 오른쪽이 따라오고, 반대도 된다
  - Ctrl+O로 연 파일의 제목이 표시된다. 수정하면 `●`가 붙고 Ctrl+S 하면 사라진다
  - 탐색기에서 `.md` 파일을 끌어다 놓으면 열린다
  - 수정한 상태에서 창을 닫으면 확인 창이 뜬다
  - Ctrl+N으로 새 창이 뜬다. 새 창에서도 F5/Ctrl+R이 새로고침하지 않는다
  - 미리보기를 클릭해 둔 상태에서도 Ctrl+S, Ctrl+F가 동작한다
  - **한글 입력 상태**에서도 Ctrl+S, Ctrl+O, Ctrl+N이 동작한다
  - Ctrl+W: 저장했으면 바로 닫히고, 수정 중이면 확인 창이 뜬다
  - Ctrl+G로 줄 번호를 입력해 이동한다. F3/Shift+F3로 다음/이전 찾기가 된다
  - 외부 링크는 브라우저로 열리고 앱 화면은 그대로다
  - 상대 경로 `.md` 링크를 누르면 그 문서가 새 창으로 열린다
  - 같은 폴더의 상대 경로 이미지가 보인다
  - 1,000줄짜리 문서에서 입력이 버벅이지 않는다
  - 상태 표시줄: 커서를 움직이면 줄/열/위치가 바뀌고, CRLF 파일은 `Windows (CR LF)`, LF 파일은 `Unix (LF)`로 보인다. 같은 파일을 Notepad++로 열어 줄/열/위치 값이 같은지 비교한다
  - BOM 파일을 열어 저장한 뒤 Notepad++에서 여전히 `UTF-8 BOM`으로 보인다
- [ ] **Step 6: 커밋** — `git commit -m "feat: 편집기/미리보기 화면 조립"`

---

### Task 8: 배포물과 README

**Files:**
- Modify: `src-tauri/tauri.conf.json`, `README.md`

- [ ] **Step 1: 연결프로그램 설정**

`bundle.fileAssociations` = `[{ "ext": ["md", "markdown"], "name": "Markdown", "description": "Markdown 문서", "role": "Editor" }]`

- [ ] **Step 2: 빌드**

Run: `pnpm tauri build`
Expected: `src-tauri/target/release/beeMdEditor.exe`, `src-tauri/target/release/bundle/nsis/beeMdEditor_*_x64-setup.exe` 생성

- [ ] **Step 3: 배포물 점검**
  - 단독 exe 크기를 기록한다(목표: 수 MB대). 더블클릭으로 바로 뜬다.
  - `beeMdEditor.exe C:\경로\문서.md`로 실행하면 그 문서가 열린다.
  - 실행 중에 다른 `.md`를 같은 방식으로 실행하면 새 창으로 열린다.
  - 설치판 설치 후 탐색기에서 `.md` 우클릭 → 연결 프로그램에 beeMdEditor가 있다.

- [ ] **Step 4: README 작성**

내용: 기능 / 단축키 / 개발 준비물(Node, pnpm, Rust, C++ 빌드도구) / 명령(`pnpm tauri dev`, `pnpm test`, `cargo test --manifest-path src-tauri/Cargo.toml`, `pnpm tauri build`) / 배포물 위치 / 서명 안 된 exe라 SmartScreen 경고가 뜰 수 있다는 안내 / 만들지 않는 것 목록.

- [ ] **Step 5: 전체 검증**

Run: `pnpm test; pnpm lint; pnpm typecheck; cargo test --manifest-path src-tauri/Cargo.toml`
Expected: 모두 통과

- [ ] **Step 6: 커밋** — `git commit -m "build: 설치판/단독 실행 파일과 README"`
