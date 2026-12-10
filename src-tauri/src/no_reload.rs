//! 화면이 한 번 뜬 뒤에는 새로고침이나 다른 주소로의 이동을 모두 막는다.
//! 어느 길로든 새로고침되면 저장 안 한 글이 확인 없이 사라진다.

use std::{
    collections::HashSet,
    sync::{Arc, Mutex},
};

use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
    webview::PageLoadEvent,
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    let loaded = Arc::new(Mutex::new(HashSet::new()));
    let is_loaded = loaded.clone();
    Builder::new("no-reload")
        .on_page_load(move |webview, payload| {
            if payload.event() == PageLoadEvent::Finished {
                loaded.lock().unwrap().insert(webview.label().to_owned());
            }
        })
        // 개발 중에는 Vite가 화면을 새로고침할 수 있어야 한다.
        .on_navigation(move |webview, _url| {
            cfg!(debug_assertions) || !is_loaded.lock().unwrap().contains(webview.label())
        })
        .build()
}
