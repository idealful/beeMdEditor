# beeMdEditor

Windows용 가벼운 마크다운 에디터. 왼쪽에서 쓰고 오른쪽에서 바로 본다.

**[설치 파일 내려받기](https://github.com/idealful/beeMdEditor/releases/latest/download/beeMdEditor-setup.exe)** (Windows 10/11 64비트)

코드 서명을 하지 않아서 처음 실행하면 SmartScreen 경고가 뜰 수 있다. `추가 정보` → `실행`을 누르면 된다.

## 기능

- 왼쪽 원본 편집, 오른쪽 실시간 미리보기. 스크롤은 양쪽이 같이 움직인다.
- `보기`: 에디터 & 미리보기 / 에디터만 / 미리보기만. 새 창은 지난번 보기로 열리지만, 미리보기만은 그 창에서만 쓰고 기억하지 않는다.
- 표, 체크리스트, 취소선, 코드 강조, 문서 기준 상대 경로 이미지와 링크
- 창 하나에 문서 하나. 새 창은 얼마든지 띄울 수 있다.
- 파일을 창에 끌어다 놓으면 열린다.
- 상태 표시줄: 길이(글자 수) / 줄 수 / 커서의 줄, 열, 위치 / 줄바꿈 / 인코딩
- 줄바꿈(LF, CR LF)과 BOM은 연 파일 그대로 저장한다.
- 라이트/다크. 처음에는 Windows 설정을 따르고, 오른쪽 위 버튼을 누르면 고른 쪽을 기억한다.
- `설정 > 스타일`: 편집기의 글자색, 배경색, 글꼴, 굵게/기울임/밑줄, 크기. 색은 라이트와 다크를 따로 기억한다.

글을 잃지 않도록 이렇게 한다.

- 저장 안 한 글이 있으면 창을 닫거나 다른 파일을 열 때 묻는다. Enter는 저장, Esc는 취소다.
- 저장 안 한 글이 있으면 Windows 종료를 막고 이유를 보여준다. 그래도 종료를 고르면 글은 사라진다.
- 저장할 파일이 다른 곳에서 바뀌었으면 덮어쓰기 전에 묻는다.
- 저장하다 실패해도 원본은 그대로 남는다.

UTF-8 문서만 연다. CP949처럼 다른 인코딩은 글자가 깨진 채 저장되지 않도록 열기를 거부한다.

## 단축키

| 단축키 | 동작 |
|---|---|
| Ctrl+N | 새 창 |
| Ctrl+O | 열기 |
| Ctrl+S / Ctrl+Shift+S | 저장 / 다른 이름으로 저장 |
| Ctrl+W | 창 닫기 |
| Ctrl+1 / Ctrl+2 / Ctrl+3 | 에디터 & 미리보기 / 에디터만 / 미리보기만 |
| Alt | 메뉴로 이동. 방향키와 Enter로 고르고 Esc로 나온다. |
| Alt+F / V / T / H | 파일 / 보기 / 설정 / 도움말 메뉴 열기 |
| Ctrl+F / Ctrl+H | 찾기 / 바꾸기 |
| F3 / Shift+F3 | 다음 / 이전 찾기 |
| Ctrl+G | 줄 번호로 이동 |
| Ctrl+Z / Ctrl+Y | 실행 취소 / 다시 실행 |
| Alt+↑↓ / Shift+Alt+↑↓ | 줄 옮기기 / 줄 복사 |
| Ctrl+Shift+K | 줄 삭제 |
| Ctrl+D | 같은 단어 추가 선택 |
| Tab / Shift+Tab | 들여쓰기 / 내어쓰기 |

## 개발

준비물: Node 22.12 이상, pnpm, Rust(MSVC), Visual Studio C++ 빌드 도구, WebView2 런타임

```powershell
pnpm install
pnpm tauri dev
```

검증:

```powershell
pnpm test
pnpm lint
pnpm typecheck
cargo test --manifest-path src-tauri/Cargo.toml
```

## 배포

새 버전을 낼 때:

1. `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `package.json`의 버전을 같이 올린다.
2. `cargo check --manifest-path src-tauri/Cargo.toml`로 `Cargo.lock`에도 반영하고 커밋해서 push한다.
3. 같은 버전의 태그를 올린다.

```powershell
git tag v0.1.1
git push origin v0.1.1
```

GitHub Actions(`.github/workflows/release.yml`)가 검증과 빌드를 하고 [Releases](https://github.com/idealful/beeMdEditor/releases)에 설치판을 올린다. [beePortal](https://portal.idealful.duckdns.org)의 다운로드 카드는 항상 최신 버전을 가리키므로 고칠 것이 없다.

빌드가 실패하면 아무것도 공개되지 않는다. [Actions](https://github.com/idealful/beeMdEditor/actions)에서 실패한 단계를 보고 고쳐서 push한 뒤, 태그를 지우고 3번을 다시 한다.

```powershell
git push origin --delete v0.1.1
git tag -d v0.1.1
```

이미 공개된 버전의 태그는 지우지 않는다. 고칠 것이 있으면 버전을 올려서 새로 낸다.

이 PC에서 직접 만들 때:

```powershell
pnpm tauri build
```

| 결과물 | 위치 |
|---|---|
| 설치 없이 실행 | `src-tauri/target/release/beeMdEditor.exe` |
| 설치판(`.md` 연결 프로그램 등록 포함) | `src-tauri/target/release/bundle/nsis/beeMdEditor_<버전>_x64-setup.exe` |

아이콘은 `src-tauri/app-icon.svg`를 고친 뒤 `pnpm tauri icon src-tauri/app-icon.svg`로 다시 만든다.

## 알려진 제한

- 한 파일에 LF와 CR LF가 섞여 있으면, 저장할 때 첫 줄의 줄바꿈으로 통일된다.
- 여러 파일을 한꺼번에 끌어다 놓으면 첫 번째 `.md`만 열린다.
- 편집기에서 선택한 글을 마우스로 끌어 옮길 수 없다. 잘라내서 붙여넣으면 된다.

## 라이선스

[MIT](LICENSE)

앱에 들어간 오픈소스의 고지는 빌드할 때 자동으로 모여 `도움말 > beeMdEditor 정보 > 오픈소스 라이선스`에 나온다. 원문을 못 찾은 패키지가 있으면 빌드가 멈추고 이름을 알려준다.

## 만들지 않는 것

탭, 폴더 트리, 플러그인, PDF/HTML 내보내기, 수식, 다이어그램, 맞춤법 검사, 자동 업데이트
