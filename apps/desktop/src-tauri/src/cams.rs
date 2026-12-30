//! The window with live cameras from around the world. Its page (ui/cams) is ours; the players in it are YouTube's, each in
//! a small page the agent serves on this computer (agent/src/livecams/player.mjs). This file owns the window and keeps it to
//! those: it can go nowhere else, its page may use two commands, and a link in a player goes to the user's browser instead.

use std::sync::{Mutex, OnceLock};

use serde_json::{json, Value};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "cams";
const PAGE: &str = "cams/index.html";
const SIZE: (f64, f64) = (900.0, 640.0);
/// Four cameras fit in it: YouTube's players may not be smaller than 200 by 200.
const MIN: (f64, f64) = (500.0, 560.0);
/// The most a message from the page may hold.
const MOST: usize = 20_000;

/// Whether the page in the window called `label` may use `command`.
pub fn may(label: &str, command: &str) -> bool {
    if label == LABEL {
        matches!(command, "cams_say" | "drag_window")
    } else {
        command != "cams_say"
    }
}

/// Whether the window, or a frame in it, may show this address: its own page, the player's page on this computer, or YouTube's player.
pub fn stays(url: &str) -> bool {
    matches!(url, "about:srcdoc" | "about:blank")
        || ["tauri://localhost/", "http://tauri.localhost/", "https://tauri.localhost/"].iter().any(|base| url.strip_prefix(base) == Some(PAGE))
        || url.strip_prefix("http://127.0.0.1:").is_some_and(|rest| rest.split_once('/').is_some_and(|(port, _)| !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit())))
        || ["https://www.youtube-nocookie.com/embed/", "https://www.youtube.com/embed/"].iter().any(|base| url.starts_with(base))
}

type Tell = Box<dyn Fn(&AppHandle, Value) + Send + Sync>;
/// Where news from the window goes: the agent.
static TELL: OnceLock<Tell> = OnceLock::new();

struct State {
    /// Counts windows: news that one closed is only told when it wasn't us who closed it.
    window: u64,
    /// The page has loaded and hears messages; until then they wait in `queue`.
    ready: bool,
    queue: Vec<Value>,
}
static STATE: Mutex<State> = Mutex::new(State { window: 0, ready: false, queue: Vec::new() });

pub fn init(tell: impl Fn(&AppHandle, Value) + Send + Sync + 'static) {
    let _ = TELL.set(Box::new(tell));
}

fn tell(app: &AppHandle, mut news: Value) {
    news["type"] = json!("cams");
    if let Some(f) = TELL.get() {
        f(app, news);
    }
}

fn to_page(w: &WebviewWindow, msg: &Value) {
    let _ = w.eval(format!("window.__cams&&__cams({msg})"));
}

/// A message from the agent, on the main thread: { do: open | show | more | idle | close, … }.
pub fn handle(app: &AppHandle, msg: &Value) {
    let what = msg.get("do").and_then(Value::as_str).unwrap_or("");
    if what == "close" {
        close(app);
        return;
    }
    let w = match app.get_webview_window(LABEL) {
        Some(w) => w,
        None if what == "open" => match open(app) {
            Ok(w) => w,
            Err(e) => return tell(app, json!({ "what": "window", "error": e.to_string() })),
        },
        // It was closed a moment ago; the agent hears that by itself.
        None => return,
    };
    let mut s = STATE.lock().unwrap();
    if s.ready {
        to_page(&w, msg);
    } else {
        s.queue.push(msg.clone());
    }
}

fn open(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let mine = {
        let mut s = STATE.lock().unwrap();
        *s = State { window: s.window + 1, ready: false, queue: Vec::new() };
        s.window
    };
    let links = app.clone();
    let mut b = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(PAGE.into()))
        .title("Live cameras")
        .inner_size(SIZE.0, SIZE.1)
        .min_inner_size(MIN.0, MIN.1)
        .resizable(true)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible_on_all_workspaces(true)
        // It comes up beside what they're doing: the keyboard stays with their app until they click it.
        .focused(false)
        .accept_first_mouse(true)
        // Nothing YouTube leaves here is kept.
        .incognito(true)
        .on_navigation(|u| stays(u.as_str()))
        // "Watch on YouTube": the agent checks the address and opens it in their browser.
        .on_new_window(move |url, _| {
            tell(&links, json!({ "what": "link", "url": url.as_str() }));
            NewWindowResponse::Deny
        });
    b = match crate::above::middle(app, SIZE) {
        Some((x, y)) => b.position(x, y),
        None => b.center(),
    };
    let w = b.build()?;
    #[cfg(target_os = "macos")]
    crate::above::over_fullscreen(&w, crate::above::VISUAL);
    let app2 = app.clone();
    w.on_window_event(move |e| {
        if let tauri::WindowEvent::Destroyed = e {
            // Closed some other way than by close(), which moves the count on first.
            if STATE.lock().unwrap().window == mine {
                tell(&app2, json!({ "what": "closed" }));
            }
        }
    });
    Ok(w)
}

/// Whether there was one.
fn close(app: &AppHandle) -> bool {
    {
        let mut s = STATE.lock().unwrap();
        s.window += 1;
        s.ready = false;
        s.queue.clear();
    }
    app.get_webview_window(LABEL).is_some_and(|w| w.destroy().is_ok())
}

/// What the page says: known words only, and never too long.
#[tauri::command]
pub fn cams_say(app: AppHandle, window: WebviewWindow, msg: Value) {
    if window.label() != LABEL || msg.to_string().len() > MOST {
        return;
    }
    match msg.get("what").and_then(Value::as_str) {
        Some("ready") => {
            let waiting = {
                let mut s = STATE.lock().unwrap();
                s.ready = true;
                std::mem::take(&mut s.queue)
            };
            for m in &waiting {
                to_page(&window, m);
            }
        }
        Some("full") => {
            let _ = if window.is_maximized().unwrap_or(false) { window.unmaximize() } else { window.maximize() };
        }
        Some("cam") => tell(&app, json!({ "what": "cam", "id": msg.get("id"), "cam": msg.get("cam"), "ok": msg.get("ok"), "why": msg.get("why") })),
        Some("settled") => tell(&app, json!({ "what": "settled", "id": msg.get("id"), "up": msg.get("up") })),
        Some("others") => tell(&app, json!({ "what": "others" })),
        Some("closed") => {
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || {
                if close(&app2) {
                    tell(&app2, json!({ "what": "closed" }));
                }
            });
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_its_own_commands() {
        for c in ["cams_say", "drag_window"] {
            assert!(may("cams", c), "{c}");
        }
        for c in ["sidecar_send", "visual_say", "panel_ask", "open_settings", "relaunch", "pick_folder", "plugin:window|close"] {
            assert!(!may("cams", c), "{c}");
        }
        assert!(may("overlay-1-0", "sidecar_send"));
        assert!(!may("panel", "cams_say"));
        assert!(!may("visual", "cams_say"));
    }

    #[test]
    fn only_its_page_and_the_players() {
        for u in [
            "tauri://localhost/cams/index.html",
            "http://tauri.localhost/cams/index.html",
            "about:blank",
            "http://127.0.0.1:50123/0123abcd/#dfVK7ld38Ys",
            "https://www.youtube-nocookie.com/embed/dfVK7ld38Ys?autoplay=1",
        ] {
            assert!(stays(u), "{u}");
        }
        for u in [
            "https://example.com/",
            "tauri://localhost/panel/index.html",
            "http://127.0.0.1/",
            "http://127.0.0.1:80@evil.example/",
            "http://127.0.0.1.evil.example/",
            "http://localhost:3000/",
            "https://www.youtube.com/watch?v=dfVK7ld38Ys",
            "https://www.youtube-nocookie.com.evil.example/embed/x",
            "file:///etc/hosts",
            "javascript:1",
            "",
        ] {
            assert!(!stays(u), "{u}");
        }
    }
}
