//! 저장 안 한 글이 있는 창이 Windows 종료/다시 시작/로그오프를 막게 한다.
//! tao는 종료 요청(WM_QUERYENDSESSION)을 처리하지 않고 바로 꺼진다.

use ::windows::{
    Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        System::Shutdown::{ShutdownBlockReasonCreate, ShutdownBlockReasonDestroy},
        UI::{
            Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
            WindowsAndMessaging::{WM_NCDESTROY, WM_QUERYENDSESSION},
        },
    },
    core::w,
};

const SUBCLASS_ID: usize = 1;

/// 창을 만든 스레드(메인 스레드)에서만 불러야 한다.
pub fn set_blocking(hwnd: HWND, block: bool) {
    unsafe {
        if block {
            let _ = SetWindowSubclass(hwnd, Some(refuse_shutdown), SUBCLASS_ID, 0);
            // Windows 종료 화면에 이 이유가 보이고, 사용자는 취소하거나 그래도 종료할 수 있다.
            let _ = ShutdownBlockReasonCreate(hwnd, w!("저장하지 않은 글이 있습니다."));
        } else {
            let _ = ShutdownBlockReasonDestroy(hwnd);
            let _ = RemoveWindowSubclass(hwnd, Some(refuse_shutdown), SUBCLASS_ID);
        }
    }
}

unsafe extern "system" fn refuse_shutdown(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
    match message {
        WM_QUERYENDSESSION => return LRESULT(0),
        WM_NCDESTROY => unsafe {
            let _ = RemoveWindowSubclass(hwnd, Some(refuse_shutdown), SUBCLASS_ID);
        },
        _ => {}
    }
    unsafe { DefSubclassProc(hwnd, message, wparam, lparam) }
}
