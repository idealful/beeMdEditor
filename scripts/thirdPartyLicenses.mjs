// 앱에 들어가는 오픈소스의 라이선스 원문을 빌드할 때 모은다.
// 화면에서는 import("virtual:third-party-licenses")로 쓴다.
import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";

const MODULE_ID = "virtual:third-party-licenses";
const RESOLVED_ID = `\0${MODULE_ID}`;

/** tauri build가 알려주는 대상. 대상마다 들어가는 오픈소스가 다르다. */
const IS_ANDROID = process.env.TAURI_ENV_PLATFORM === "android";
const RUST_TARGET = IS_ANDROID ? "aarch64-linux-android" : "x86_64-pc-windows-msvc";

/** 패키지에 라이선스 파일이 없어서 공식 저장소의 원문을 따로 넣어 둔 것 */
const SAVED_TEXTS = {
  "webview2-com": "webview2-com.txt",
  "webview2-com-sys": "webview2-com.txt",
  ndk: "ndk.txt",
  "ndk-context": "ndk.txt",
  "ndk-sys": "ndk.txt",
};

export function thirdPartyLicenses() {
  return {
    name: "third-party-licenses",
    resolveId: (id) => (id === MODULE_ID ? RESOLVED_ID : undefined),
    load: (id) =>
      id === RESOLVED_ID ? `export default ${JSON.stringify(collectNotices())}` : undefined,
  };
}

export function collectNotices() {
  return buildNotices([...npmPackages(), ...cratePackages(), ...platformLibraries(), rustLibrary()]);
}

/** @returns {{ packages: { name: string, version: string, license: string, url: string, text: number }[], texts: string[] }} */
export function buildNotices(entries) {
  const missing = entries.filter(({ text }) => !text.trim()).map(({ name }) => name);
  if (missing.length > 0) {
    throw new Error(
      `라이선스 원문을 못 찾았습니다: ${missing.join(", ")}\n` +
        "공식 저장소의 원문을 scripts/licenses에 넣고 SAVED_TEXTS에 적어 주세요.",
    );
  }
  const texts = [];
  const indexes = new Map();
  const packages = entries
    .toSorted((a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version))
    .map(({ text, ...entry }) => {
      const normalized = text.replaceAll("\r\n", "\n").trim();
      if (!indexes.has(normalized)) indexes.set(normalized, texts.push(normalized) - 1);
      return { ...entry, text: indexes.get(normalized) };
    });
  return { packages, texts };
}

/** 여러 라이선스 중에 고를 수 있고 MIT가 있으면 MIT만 쓴다. 아니면 전부 쓴다. */
export function pickLicenseFiles(license, files) {
  const found = files.filter((file) => /^(licen[cs]e|copying|copyright|unlicense)/i.test(file));
  const notices = files.filter((file) => /^notice/i.test(file));
  const mit = / AND /i.test(license) ? [] : found.filter((file) => /mit/i.test(file));
  return [...(mit.length > 0 ? mit : found), ...notices];
}

/** exe에 들어가는 크레이트만. 빌드/테스트 때만 쓰는 것과 매크로는 들어가지 않는다. */
export function linkedCrates({ packages, resolve }) {
  const byId = new Map(packages.map((crate) => [crate.id, crate]));
  const deps = new Map(resolve.nodes.map((node) => [node.id, node.deps]));
  const linked = new Set();
  const visit = (id) => {
    const isMacro = byId.get(id).targets.some(({ kind }) => kind.includes("proc-macro"));
    if (linked.has(id) || isMacro) return;
    linked.add(id);
    for (const { pkg, dep_kinds } of deps.get(id) ?? []) {
      if (dep_kinds.some(({ kind }) => kind === null)) visit(pkg);
    }
  };
  visit(resolve.root);
  linked.delete(resolve.root);
  return [...linked].map((id) => byId.get(id)).toSorted((a, b) => a.name.localeCompare(b.name));
}

function npmPackages() {
  const byLicense = JSON.parse(run("pnpm licenses list --prod --json"));
  return Object.values(byLicense)
    .flat()
    .flatMap(({ name, license, paths }) =>
      paths.map((path) => ({
        name,
        version: JSON.parse(readFileSync(join(path, "package.json"), "utf8")).version,
        license,
        url: `https://www.npmjs.com/package/${name}`,
        text: readLicense(path, license),
      })),
    );
}

function cratePackages() {
  const metadata = JSON.parse(
    run(
      `cargo metadata --format-version 1 --locked --manifest-path src-tauri/Cargo.toml --filter-platform ${RUST_TARGET}`,
    ),
  );
  const crates = linkedCrates(metadata).map((crate) => ({
    name: crate.name,
    version: crate.version,
    license: crate.license,
    url: `https://crates.io/crates/${crate.name}/${crate.version}`,
    repository: crate.repository,
    text:
      crate.name in SAVED_TEXTS
        ? readSaved(SAVED_TEXTS[crate.name])
        : readLicense(dirname(crate.manifest_path), crate.license),
  }));
  return crates.map(({ repository, ...crate }) => ({
    ...crate,
    text: crate.text || borrowText(crate, repository, crates),
  }));
}

/** 파일을 빠뜨린 크레이트는 같은 저장소의 형제나, 저작권자 이름이 안 들어가는 MPL 원문을 쓴다. */
function borrowText({ license }, repository, crates) {
  const lender = crates.find(
    (other) =>
      other.text &&
      other.license === license &&
      (other.repository === repository || license === "MPL-2.0"),
  );
  return lender?.text ?? "";
}

/** npm이나 크레이트가 아닌 방법으로 들어가는 것 */
function platformLibraries() {
  return IS_ANDROID ? androidLibraries() : [webviewLoader()];
}

/** Gradle이 APK에 넣는 것. 버전은 Tauri가 정하고 바뀔 수 있어서 적지 않는다. */
function androidLibraries() {
  const text = readSaved("apache-2.0.txt");
  return [
    ["AndroidX", "https://github.com/androidx/androidx"],
    ["Jackson", "https://github.com/FasterXML/jackson"],
    ["Kotlin Standard Library", "https://github.com/JetBrains/kotlin"],
    ["kotlinx.coroutines", "https://github.com/Kotlin/kotlinx.coroutines"],
    ["Material Components for Android", "https://github.com/material-components/material-components-android"],
  ].map(([name, url]) => ({ name, version: "", license: "Apache-2.0", url, text }));
}

/** webview2-com-sys 안에 들어 있는 Microsoft의 정적 라이브러리 */
function webviewLoader() {
  return {
    name: "Microsoft WebView2 Loader",
    version: "",
    license: "BSD-3-Clause",
    url: "https://www.nuget.org/packages/Microsoft.Web.WebView2",
    text: readSaved("webview2-loader.txt"),
  };
}

function rustLibrary() {
  const html = readFileSync(
    join(run("rustc --print sysroot").trim(), "share/doc/rust/COPYRIGHT-library.html"),
    "utf8",
  );
  return {
    name: "Rust Standard Library",
    version: run("rustc --version").split(" ")[1],
    license: "MIT OR Apache-2.0",
    url: "https://github.com/rust-lang/rust",
    text: htmlToText(html),
  };
}

function htmlToText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>|<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")
    .replace(/\n(\s*\n)+/g, "\n\n");
}

function readLicense(folder, license) {
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);
  return pickLicenseFiles(license, files)
    .map((file) => readFileSync(join(folder, file), "utf8").trim())
    .join("\n\n----------\n\n");
}

function readSaved(file) {
  return readFileSync(join(import.meta.dirname, "licenses", file), "utf8");
}

function run(command) {
  return execSync(command, {
    cwd: join(import.meta.dirname, ".."),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  });
}
