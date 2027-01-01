#[cfg(target_os = "android")]
mod android;
#[cfg(windows)]
mod desktop;
#[cfg(windows)]
mod no_reload;
#[cfg(windows)]
mod shutdown_guard;
#[cfg(windows)]
mod system_info;
mod text_file;
#[cfg(windows)]
mod windows;

#[cfg(target_os = "android")]
use android as platform;
#[cfg(windows)]
use desktop as platform;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    platform::run()
}
