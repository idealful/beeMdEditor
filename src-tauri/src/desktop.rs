//! Windows 앱. 같은 이름의 명령이 android.rs에도 있다. 한쪽을 바꾸면 다른 쪽도 확인한다.

use std::path::Path;

use tauri::{AppHandle, Manager, State, WebviewWindow};

use crate::{
    no_reload, shutdown_guard,
    system_info::{self, Font},
    text_file::{self, TextFile},
    windows::{self, StartupFiles},
};

#[tauri::command]
async fn read_text_file(path: String) -> Result<TextFile, String> {
    text_file::read(Path::new(&path))
}

#[tauri::command]
async fn write_text_file(path: String, contents: String, bom: bool) -> Result<String, String> {
    text_file::write(Path::new(&path), &contents, bom)
}

#[tauri::command]
async fn file_version(path: String) -> Option<String> {
    text_file::version(Path::new(&path))
}

#[tauri::command]
async fn open_window(app: AppHandle, path: Option<String>) -> Result<(), String> {
    windows::open(&app, path).map_err(|e| format!("새 창을 열 수 없습니다.\n{e}"))
}

#[tauri::command]
fn take_startup_file(window: WebviewWindow, files: State<StartupFiles>) -> Option<String> {
    files.take(window.label())
}

#[tauri::command]
fn set_unsaved(window: WebviewWindow, unsaved: bool) -> Result<(), String> {
    let target = window.clone();
    window
        .run_on_main_thread(move || {
            if let Ok(hwnd) = target.hwnd() {
                shutdown_guard::set_blocking(hwnd, unsaved);
            }
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_fonts() -> Result<Vec<Font>, String> {
    system_info::installed_fonts().map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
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
        os: system_info::os_version(),
    }
}

pub fn run() {
    tauri::Builder::default()
        // 이미 실행 중이면 새 프로세스 대신 여기로 온다. 반드시 첫 번째 플러그인이어야 한다.
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            let app = app.clone();
            let path = windows::file_arg(&args, Path::new(&cwd));
            std::thread::spawn(move || {
                if let Err(e) = windows::open(&app, path) {
                    eprintln!("새 창을 열 수 없습니다: {e}");
                }
            });
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(no_reload::init())
        .manage(StartupFiles::default())
        .setup(|app| {
            let args: Vec<String> = std::env::args_os()
                .map(|arg| arg.to_string_lossy().into_owned())
                .collect();
            let cwd = std::env::current_dir().unwrap_or_default();
            if let Some(path) = windows::file_arg(&args, &cwd) {
                app.state::<StartupFiles>().assign("main", path);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            read_text_file,
            write_text_file,
            file_version,
            open_window,
            take_startup_file,
            set_unsaved,
            list_fonts,
            app_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
