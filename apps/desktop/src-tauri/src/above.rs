//! Windows that stay above another app that fills the screen. In a file of its own because examples/visual_proof.rs
//! loads visual.rs, which uses it, without the rest of the shell.

use tauri::WebviewWindow;

/// The overlay and the panel: one above the status bar.
pub const TOP: isize = 26;
/// A visual: under the overlay, which holds Stop and Jarvis' questions.
pub const VISUAL: isize = 25;

/// Tauri's always-on-top is the floating level, under games' own fullscreen windows (GLFW, e.g. Minecraft, puts
/// them at the status bar level), and only fullScreenAuxiliary windows may join another app's fullscreen Space.
/// So: at the status bar's level or above, allowed over fullscreen apps, like the voice helper's sidekick.
pub fn over_fullscreen(w: &WebviewWindow, level: isize) {
    let Ok(p) = w.ns_window() else { return };
    let p = p as usize;
    let _ = w.run_on_main_thread(move || unsafe {
        use objc2::msg_send;
        use objc2::runtime::AnyObject;
        const FULL_SCREEN_AUXILIARY: usize = 1 << 8;
        let win = p as *mut AnyObject;
        let behavior: usize = msg_send![win, collectionBehavior];
        let _: () = msg_send![win, setCollectionBehavior: behavior | FULL_SCREEN_AUXILIARY];
        let _: () = msg_send![win, setLevel: level];
    });
}
