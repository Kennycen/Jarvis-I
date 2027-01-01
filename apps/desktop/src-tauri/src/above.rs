//! Windows that stay above another app that fills the screen, and where they open. In a file of its own because examples/visual_proof.rs
//! loads visual.rs, which uses it, without the rest of the shell. Only the levels are for the Mac alone.

use tauri::AppHandle;
#[cfg(target_os = "macos")]
use tauri::WebviewWindow;

/// The overlay and the panel: one above the status bar.
#[cfg(target_os = "macos")]
pub const TOP: isize = 26;
/// A visual, or the live cameras: under the overlay, which holds Stop and Jarvis' questions.
#[cfg(target_os = "macos")]
pub const VISUAL: isize = 25;

/// Tauri's always-on-top is the floating level, under games' own fullscreen windows (GLFW, e.g. Minecraft, puts
/// them at the status bar level), and only fullScreenAuxiliary windows may join another app's fullscreen Space.
/// So: at the status bar's level or above, allowed over fullscreen apps, like the voice helper's sidekick.
#[cfg(target_os = "macos")]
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

/// The top left corner that puts a window of this size in the middle of the screen the pointer is on.
pub fn middle(app: &AppHandle, size: (f64, f64)) -> Option<(f64, f64)> {
    let raw = app.cursor_position().ok()?;
    let main = app.primary_monitor().ok().flatten().map_or(1.0, |m| m.scale_factor());
    app.available_monitors().ok()?.iter().find_map(|m| {
        let s = m.scale_factor();
        let (p, z) = (m.position().to_logical::<f64>(s), m.size().to_logical::<f64>(s));
        // macOS gives the pointer in points times the main screen's scale, the others in this screen's pixels.
        let by = if cfg!(target_os = "macos") { main } else { s };
        let (x, y) = (raw.x / by, raw.y / by);
        (x >= p.x && x < p.x + z.width && y >= p.y && y < p.y + z.height)
            .then_some((p.x + (z.width - size.0) / 2.0, p.y + (z.height - size.1) / 2.0))
    })
}
