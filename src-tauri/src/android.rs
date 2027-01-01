//! Android 앱. 같은 이름의 명령이 desktop.rs에도 있다. 한쪽을 바꾸면 다른 쪽도 확인한다.
//!
//! Android는 파일 경로 대신 content:// 주소를 준다. 주소를 다루는 일은
//! android/DocumentPlugin.kt가 하고, 여기서는 그쪽이 연 파일을 읽고 쓴다.

use std::{
    fs::File,
    io::{Read, Write},
    os::fd::FromRawFd,
    sync::Mutex,
};

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use tauri::{
    AppHandle, Emitter, Manager, RunEvent, State, Wry,
    plugin::{Builder, PluginHandle, TauriPlugin},
};

use crate::text_file::{self, TextFile};

/// 영상 같은 큰 파일을 잘못 고르면 메모리가 모자라 앱이 죽는다.
const MAX_BYTES: u64 = 32 * 1024 * 1024;

struct Documents(PluginHandle<Wry>);

#[derive(Deserialize)]
struct Picked {
    /// 취소했으면 None
    path: Option<String>,
}

#[derive(Deserialize)]
struct Descriptor {
    fd: i32,
}

impl Documents {
    async fn call<T: DeserializeOwned>(
        &self,
        command: &str,
        args: impl Serialize,
    ) -> Result<T, String> {
        self.0
            .run_mobile_plugin_async(command, args)
            .await
            .map_err(|e| e.to_string())
    }

    async fn open(&self, path: &str, mode: &str) -> Result<File, String> {
        let args = serde_json::json!({ "path": path, "mode": mode });
        let Descriptor { fd } = self.call("openDescriptor", args).await?;
        // detachFd로 넘겨받았으므로 이 File이 유일한 주인이고, 여기서 닫힌다.
        Ok(unsafe { File::from_raw_fd(fd) })
    }

    async fn read(&self, path: &str) -> Result<Vec<u8>, String> {
        let file = self.open(path, "r").await?;
        let mut bytes = Vec::new();
        file.take(MAX_BYTES + 1)
            .read_to_end(&mut bytes)
            .map_err(|e| e.to_string())?;
        if bytes.len() as u64 > MAX_BYTES {
            return Err("32MB보다 큰 파일은 열 수 없습니다.".into());
        }
        Ok(bytes)
    }
}

/// 다른 앱에서 "이 앱으로 열기"를 한 파일. 화면이 준비되면 가져간다.
#[derive(Default)]
struct OpenedFile(Mutex<Option<String>>);

#[tauri::command]
async fn pick_open_path(documents: State<'_, Documents>) -> Result<Option<String>, String> {
    let picked: Picked = documents.call("pickOpen", ()).await?;
    Ok(picked.path)
}

#[tauri::command]
async fn pick_save_path(
    name: String,
    documents: State<'_, Documents>,
) -> Result<Option<String>, String> {
    let args = serde_json::json!({ "name": name });
    let picked: Picked = documents.call("pickSave", args).await?;
    Ok(picked.path)
}

#[tauri::command]
async fn read_text_file(path: String, documents: State<'_, Documents>) -> Result<TextFile, String> {
    let bytes = documents
        .read(&path)
        .await
        .map_err(|e| format!("파일을 열 수 없습니다.\n{e}"))?;
    text_file::decode(&bytes)
}

/// Android의 파일 주소로는 임시 파일을 만들어 바꿔치기할 수 없어서 바로 쓴다.
/// 쓰다가 실패해도 글은 편집기와 임시 보관(draft.ts)에 남아 있다.
#[tauri::command]
async fn write_text_file(
    path: String,
    contents: String,
    bom: bool,
    documents: State<'_, Documents>,
) -> Result<String, String> {
    let bytes = text_file::encode(&contents, bom);
    let describe = |e: String| {
        format!(
            "파일을 저장할 수 없습니다. 읽기 전용일 수 있으니 '다른 이름으로 저장'을 써 보세요.\n{e}"
        )
    };
    // t가 없으면 글이 짧아졌을 때 옛 글의 끝이 남는다.
    let mut file = documents.open(&path, "wt").await.map_err(describe)?;
    file.write_all(&bytes)
        .map_err(|e| describe(e.to_string()))?;
    // 클라우드 앱이 준 파일은 sync를 지원하지 않을 수 있다. 그래도 글은 이미 넘어갔다.
    let _ = file.sync_all();
    Ok(text_file::fingerprint(&bytes))
}

#[tauri::command]
async fn file_version(
    path: String,
    documents: State<'_, Documents>,
) -> Result<Option<String>, String> {
    let bytes = documents.read(&path).await.ok();
    Ok(bytes.map(|bytes| text_file::fingerprint(&bytes)))
}

#[tauri::command]
async fn take_startup_file(
    opened: State<'_, OpenedFile>,
    documents: State<'_, Documents>,
) -> Result<Option<String>, String> {
    let Some(uri) = opened.0.lock().unwrap().take() else {
        return Ok(None);
    };
    let args = serde_json::json!({ "path": uri });
    let named: Picked = documents.call("nameOf", args).await?;
    Ok(named.path)
}

#[derive(Serialize)]
struct AppInfo {
    version: String,
    tauri: &'static str,
    webview: String,
    os: String,
}

#[tauri::command]
async fn app_info(app: AppHandle) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        tauri: tauri::VERSION,
        webview: tauri::webview_version().unwrap_or_else(|_| "알 수 없음".into()),
        os: os_version(),
    }
}

/// 예: Android 15
fn os_version() -> String {
    let release = std::process::Command::new("getprop")
        .arg("ro.build.version.release")
        .output()
        .map(|output| String::from_utf8_lossy(&output.stdout).trim().to_owned())
        .unwrap_or_default();
    format!("Android {release}").trim_end().to_owned()
}

fn documents() -> TauriPlugin<Wry> {
    Builder::new("documents")
        .setup(|app, api| {
            let handle = api.register_android_plugin("dev.bee.mdeditor", "DocumentPlugin")?;
            app.manage(Documents(handle));
            Ok(())
        })
        .build()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(documents())
        .manage(OpenedFile::default())
        .invoke_handler(tauri::generate_handler![
            pick_open_path,
            pick_save_path,
            read_text_file,
            write_text_file,
            file_version,
            take_startup_file,
            app_info
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            // 앱이 꺼져 있었으면 화면보다 먼저, 켜져 있었으면 나중에 온다.
            // 어느 쪽이든 화면이 take_startup_file로 가져간다.
            if let RunEvent::Opened { urls } = event
                && let Some(url) = urls.into_iter().next()
            {
                *app.state::<OpenedFile>().0.lock().unwrap() = Some(url.into());
                let _ = app.emit("file-opened", ());
            }
        });
}
