// android/ 폴더의 코드를 Tauri가 만든 Android 프로젝트에 넣는다. `pnpm tauri android init` 다음에 한 번 실행한다.
// Android 프로젝트(src-tauri/gen/android)는 언제든 새로 만들 수 있어서 저장소에 넣지 않고, 직접 고치지도 않는다.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const main = join(root, "src-tauri/gen/android/app/src/main");
const manifest = join(main, "AndroidManifest.xml");

if (!existsSync(manifest)) {
  throw new Error("Android 프로젝트가 없습니다. 먼저 pnpm tauri android init을 실행해 주세요.");
}

for (const file of ["MainActivity.kt", "DocumentPlugin.kt"]) {
  copyFileSync(join(root, "android", file), join(main, "java/dev/bee/mdeditor", file));
}

// Android 10 이하는 이것이 있어야 키보드 높이를 앱에 알려준다. MainActivity.kt가 그만큼 화면을 줄인다.
const xml = readFileSync(manifest, "utf8");
if (!xml.includes("windowSoftInputMode")) {
  const activity = 'android:name=".MainActivity"';
  if (!xml.includes(activity)) {
    throw new Error(`AndroidManifest.xml에서 ${activity}를 못 찾았습니다. Tauri 양식이 바뀐 것 같습니다.`);
  }
  writeFileSync(
    manifest,
    xml.replace(activity, `${activity}\n            android:windowSoftInputMode="adjustResize"`),
  );
}
console.log("Android 프로젝트에 앱 코드를 넣었습니다.");
