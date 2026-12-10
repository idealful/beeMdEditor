//! 창 생성과, 창이 열리자마자 보여줄 파일 관리.

use std::{
    collections::HashMap,
    path::Path,
    sync::{
        Mutex,
        atomic::{AtomicUsize, Ordering},
    },
};

use tauri::{AppHandle, Manager, WebviewWindowBuilder};

/// 창 label별로, 화면이 준비되면 열 파일
#[derive(Default)]
pub struct StartupFiles(Mutex<HashMap<String, String>>);

impl StartupFiles {
    pub fn assign(&self, label: &str, path: String) {
        self.0.lock().unwrap().insert(label.to_owned(), path);
    }

    pub fn take(&self, label: &str) -> Option<String> {
        self.0.lock().unwrap().remove(label)
    }
}

/// 실행 인자에서 열 파일을 찾는다. 상대 경로는 실행한 폴더(cwd) 기준이다.
pub fn file_arg(args: &[String], cwd: &Path) -> Option<String> {
    let path = args.iter().skip(1).find(|arg| !arg.starts_with('-'))?;
    Some(cwd.join(path).to_string_lossy().into_owned())
}

/// 새 창을 연다. Windows에서는 메인 스레드에서 부르면 멈추므로,
/// async 명령이나 별도 스레드에서만 부른다.
pub fn open(app: &AppHandle, path: Option<String>) -> tauri::Result<()> {
    static NEXT: AtomicUsize = AtomicUsize::new(1);
    let label = format!("doc-{}", NEXT.fetch_add(1, Ordering::Relaxed));

    // 첫 창(tauri.conf.json)과 같은 설정으로 만든다.
    let mut config = app.config().app.windows[0].clone();
    config.label = label;

    if let Some(path) = path {
        app.state::<StartupFiles>().assign(&config.label, path);
    }
    let window = WebviewWindowBuilder::from_config(app, &config)?.build()?;
    window.set_focus()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn startup_file_is_taken_once_per_window() {
        let files = StartupFiles::default();
        files.assign("doc-1", r"C:\a.md".into());
        assert_eq!(files.take("main"), None);
        assert_eq!(files.take("doc-1"), Some(r"C:\a.md".into()));
        assert_eq!(files.take("doc-1"), None);
    }

    #[test]
    fn file_argument_is_the_first_non_flag() {
        let cwd = Path::new(r"C:\work");
        assert_eq!(
            file_arg(&args(&["beeMdEditor.exe", r"D:\a b.md"]), cwd),
            Some(r"D:\a b.md".into())
        );
        assert_eq!(
            file_arg(&args(&["beeMdEditor.exe", "--flag", r"D:\a.md"]), cwd),
            Some(r"D:\a.md".into())
        );
        assert_eq!(file_arg(&args(&["beeMdEditor.exe"]), cwd), None);
        assert_eq!(file_arg(&args(&["beeMdEditor.exe", "--flag"]), cwd), None);
    }

    #[test]
    fn relative_file_argument_uses_the_callers_folder() {
        assert_eq!(
            file_arg(
                &args(&["beeMdEditor.exe", r"docs\a.md"]),
                Path::new(r"C:\work")
            ),
            Some(r"C:\work\docs\a.md".into())
        );
    }
}
