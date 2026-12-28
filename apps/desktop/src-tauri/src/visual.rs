//! The window a visual lives in (docs/decisions/0005). The program in it was written by an AI, so it runs in a sealed
//! frame inside this window's page, and this file is the shell's half of the seal: the page can't leave, it may use two
//! commands and no others, and when it stops answering the window is destroyed. It's a window of its own, so a program
//! that never ends can't freeze the overlay, which holds Stop and Jarvis' questions.
//!
//! Nothing here uses the rest of the shell but above.rs: examples/visual_proof.rs loads this file to try to break out.

use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "visual";
const PAGE: &str = "visual/index.html";
const SIZE: (f64, f64) = (760.0, 520.0);
const MIN: (f64, f64) = (420.0, 320.0);
/// The page says it's alive once a second; this long without a word and it's stuck.
const STUCK_MS: u64 = 3_000;
/// The most a message from the page may hold.
const MOST: usize = 20_000;

/// Whether the page in the window called `label` may use `command`.
pub fn may(label: &str, command: &str) -> bool {
    if label == LABEL {
        matches!(command, "visual_say" | "drag_window")
    } else {
        command != "visual_say"
    }
}

/// Whether the visual's window may show this address: its own page, or the page made for the sealed frame.
pub fn stays(url: &str) -> bool {
    matches!(url, "about:srcdoc" | "about:blank")
        || ["tauri://localhost/", "http://tauri.localhost/", "https://tauri.localhost/"]
            .iter()
            .any(|base| url.strip_prefix(base) == Some(PAGE))
}

/// Tells a page that hangs from one that is only covered by another window (its timers sleep then).
pub struct Watch {
    /// When it last said something. None: nothing to watch yet.
    last: Option<u64>,
    asleep: bool,
}

impl Watch {
    pub const fn new() -> Self {
        Watch { last: None, asleep: false }
    }
    pub fn alive(&mut self, now_ms: u64) {
        self.last = Some(now_ms);
    }
    pub fn asleep(&mut self, on: bool, now_ms: u64) {
        self.asleep = on;
        self.last = Some(now_ms);
    }
    pub fn stuck(&self, now_ms: u64) -> bool {
        !self.asleep && self.last.is_some_and(|t| now_ms.saturating_sub(t) > STUCK_MS)
    }
}

type Tell = Box<dyn Fn(&AppHandle, Value) + Send + Sync>;
/// Where news from the window goes: the agent.
static TELL: OnceLock<Tell> = OnceLock::new();

struct State {
    watch: Watch,
    /// Counts windows, so what watches one never closes the next.
    window: u64,
    /// The page has loaded and hears messages; until then they wait in `queue`.
    ready: bool,
    queue: Vec<Value>,
}
static STATE: Mutex<State> = Mutex::new(State { watch: Watch::new(), window: 0, ready: false, queue: Vec::new() });

/// Milliseconds since the first call. It stands still while the Mac sleeps, so waking up doesn't look like a hang.
fn now() -> u64 {
    static START: OnceLock<Instant> = OnceLock::new();
    START.get_or_init(Instant::now).elapsed().as_millis() as u64
}

pub fn init(tell: impl Fn(&AppHandle, Value) + Send + Sync + 'static) {
    let _ = TELL.set(Box::new(tell));
}

fn tell(app: &AppHandle, mut news: Value) {
    news["type"] = json!("visual");
    if let Some(f) = TELL.get() {
        f(app, news);
    }
}

fn to_page(w: &WebviewWindow, msg: &Value) {
    let _ = w.eval(format!("window.__visual&&__visual({msg})"));
}

/// A message from the agent, on the main thread: { do: open | load | show | close, … }.
pub fn handle(app: &AppHandle, msg: &Value) {
    let what = msg.get("do").and_then(Value::as_str).unwrap_or("");
    if what == "close" {
        close(app);
        return;
    }
    let up = app.get_webview_window(LABEL);
    let w = match up {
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
        *s = State { watch: Watch::new(), window: s.window + 1, ready: false, queue: Vec::new() };
        s.window
    };
    let mut b = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(PAGE.into()))
        .title("Jarvis")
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
        // A store of its own that is never saved, so the dead end below is this window's alone.
        .incognito(true)
        .on_navigation(|u| stays(u.as_str()));
    b = match middle(app) {
        Some((x, y)) => b.position(x, y),
        None => b.center(),
    };
    let w = b.build()?;
    #[cfg(target_os = "macos")]
    {
        no_network(&w);
        dead_end(&w);
        crate::above::over_fullscreen(&w, crate::above::VISUAL);
    }
    let app2 = app.clone();
    w.on_window_event(move |e| {
        if let tauri::WindowEvent::Destroyed = e {
            // Closed some other way than by close() or drop_stuck(), which move the count on first.
            if STATE.lock().unwrap().window == mine {
                tell(&app2, json!({ "what": "closed" }));
            }
        }
    });
    let app2 = app.clone();
    std::thread::spawn(move || watch(&app2, mine));
    Ok(w)
}

/// The top left corner that puts the window in the middle of the screen the pointer is on.
fn middle(app: &AppHandle) -> Option<(f64, f64)> {
    let raw = app.cursor_position().ok()?;
    let main = app.primary_monitor().ok().flatten().map_or(1.0, |m| m.scale_factor());
    app.available_monitors().ok()?.iter().find_map(|m| {
        let s = m.scale_factor();
        let (p, z) = (m.position().to_logical::<f64>(s), m.size().to_logical::<f64>(s));
        // macOS gives the pointer in points times the main screen's scale, the others in this screen's pixels.
        let by = if cfg!(target_os = "macos") { main } else { s };
        let (x, y) = (raw.x / by, raw.y / by);
        (x >= p.x && x < p.x + z.width && y >= p.y && y < p.y + z.height)
            .then_some((p.x + (z.width - SIZE.0) / 2.0, p.y + (z.height - SIZE.1) / 2.0))
    })
}

/// Destroyed, not asked: a page that hangs can't answer. Whether there was one.
fn close(app: &AppHandle) -> bool {
    {
        let mut s = STATE.lock().unwrap();
        s.window += 1;
        s.ready = false;
        s.queue.clear();
    }
    let Some(w) = app.get_webview_window(LABEL) else { return false };
    #[cfg(target_os = "macos")]
    end_process(&w);
    let _ = w.destroy();
    true
}

/// The second wall: this window's traffic goes to a proxy that isn't there. The only thing found that stops a program
/// from having a website's name looked up (`dns-prefetch`). From macOS 14; the functions are looked up by name because
/// older ones don't have them.
#[cfg(target_os = "macos")]
fn dead_end(w: &WebviewWindow) {
    use std::ffi::{c_char, c_void};
    extern "C" {
        fn dlsym(handle: *mut c_void, name: *const c_char) -> *mut c_void;
    }
    let _ = w.with_webview(|wv| unsafe {
        use objc2::runtime::{AnyObject, Bool};
        use objc2::{class, msg_send, sel};
        const ANYWHERE: *mut c_void = -2isize as *mut c_void; // RTLD_DEFAULT
        let (host, proxy) = (dlsym(ANYWHERE, c"nw_endpoint_create_host".as_ptr()), dlsym(ANYWHERE, c"nw_proxy_config_create_http_connect".as_ptr()));
        let web = wv.inner() as *mut AnyObject;
        let cfg: *mut AnyObject = msg_send![web, configuration];
        let store: *mut AnyObject = msg_send![cfg, websiteDataStore];
        let saved: Bool = msg_send![store, isPersistent];
        let can: Bool = msg_send![store, respondsToSelector: sel!(setProxyConfigurations:)];
        if host.is_null() || proxy.is_null() || saved.as_bool() || !can.as_bool() {
            return;
        }
        let host: extern "C" fn(*const c_char, *const c_char) -> *mut AnyObject = std::mem::transmute(host);
        let proxy: extern "C" fn(*mut AnyObject, *mut AnyObject) -> *mut AnyObject = std::mem::transmute(proxy);
        let to = proxy(host(c"127.0.0.1".as_ptr(), c"9".as_ptr()), std::ptr::null_mut());
        if !to.is_null() {
            let all: *mut AnyObject = msg_send![class!(NSArray), arrayWithObject: to];
            let _: () = msg_send![store, setProxyConfigurations: all];
        }
    });
}

/// A program that never ends would go on using the processor after its window has gone, so its process ends first.
#[cfg(target_os = "macos")]
fn end_process(w: &WebviewWindow) {
    let _ = w.with_webview(|wv| unsafe {
        use objc2::runtime::{AnyObject, Bool};
        use objc2::{msg_send, sel};
        let web = wv.inner() as *mut AnyObject;
        let can: Bool = msg_send![web, respondsToSelector: sel!(_killWebContentProcessAndResetState)];
        if can.as_bool() {
            let _: () = msg_send![web, _killWebContentProcessAndResetState];
        }
    });
}

/// Closes window number `mine` when its page stops answering.
fn watch(app: &AppHandle, mine: u64) {
    loop {
        std::thread::sleep(Duration::from_millis(250));
        let stuck = {
            let s = STATE.lock().unwrap();
            if s.window != mine {
                return;
            }
            s.watch.stuck(now())
        };
        if stuck {
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || {
                if STATE.lock().unwrap().window == mine {
                    close(&app2);
                    tell(&app2, json!({ "what": "stuck" }));
                }
            });
            return;
        }
    }
}

/// What the page says. It holds an AI's program, so nothing in here is trusted: known words only, and never too long.
#[tauri::command]
pub fn visual_say(app: AppHandle, window: WebviewWindow, msg: Value) {
    if window.label() != LABEL || msg.to_string().len() > MOST {
        return;
    }
    match msg.get("what").and_then(Value::as_str) {
        Some("ready") => {
            let waiting = {
                let mut s = STATE.lock().unwrap();
                s.ready = true;
                s.watch.alive(now());
                std::mem::take(&mut s.queue)
            };
            for m in &waiting {
                to_page(&window, m);
            }
        }
        Some("alive") => STATE.lock().unwrap().watch.alive(now()),
        Some("asleep") => STATE.lock().unwrap().watch.asleep(true, now()),
        Some("awake") => STATE.lock().unwrap().watch.asleep(false, now()),
        Some("full") => {
            let _ = if window.is_maximized().unwrap_or(false) { window.unmaximize() } else { window.maximize() };
        }
        Some("checked") => tell(&app, json!({ "what": "checked", "id": msg.get("id"), "problems": msg.get("problems") })),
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

/// Ways to the network that the frame's policy doesn't cover (found with visual_proof.rs), and a few that it does.
#[cfg(target_os = "macos")]
const OFF: [&[u8]; 6] = [b"PeerConnectionEnabled", b"LinkPreconnect", b"LinkPreconnectEarlyHintsEnabled", b"WebTransportEnabled", b"WebSocketEnabled", b"BeaconAPIEnabled"];

/// Switches them off in this window.
#[cfg(target_os = "macos")]
fn no_network(w: &WebviewWindow) {
    let _ = w.with_webview(|wv| unsafe {
        use objc2::runtime::{AnyClass, AnyObject, Bool};
        use objc2::{msg_send, sel};
        let Some(cls) = AnyClass::get(c"WKPreferences") else { return };
        let known: Bool = msg_send![cls, respondsToSelector: sel!(_features)];
        let web = wv.inner() as *mut AnyObject;
        let cfg: *mut AnyObject = msg_send![web, configuration];
        let prefs: *mut AnyObject = msg_send![cfg, preferences];
        if !known.as_bool() || prefs.is_null() {
            return;
        }
        let can: Bool = msg_send![prefs, respondsToSelector: sel!(_setEnabled:forFeature:)];
        if !can.as_bool() {
            return;
        }
        let feats: *mut AnyObject = msg_send![cls, _features];
        let n: usize = msg_send![feats, count];
        for i in 0..n {
            let f: *mut AnyObject = msg_send![feats, objectAtIndex: i];
            let key: *mut AnyObject = msg_send![f, key];
            if key.is_null() {
                continue;
            }
            let c: *const std::ffi::c_char = msg_send![key, UTF8String];
            if !c.is_null() && OFF.contains(&std::ffi::CStr::from_ptr(c).to_bytes()) {
                let _: () = msg_send![prefs, _setEnabled: Bool::NO, forFeature: f];
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_its_own_commands() {
        for c in ["visual_say", "drag_window"] {
            assert!(may("visual", c), "{c}");
        }
        for c in ["sidecar_send", "panel_ask", "open_settings", "relaunch", "pick_folder", "set_typing", "plugin:window|close"] {
            assert!(!may("visual", c), "{c}");
        }
        assert!(may("overlay-1-0", "sidecar_send"));
        assert!(!may("panel", "visual_say"));
    }

    #[test]
    fn never_leaves_its_page() {
        for u in ["tauri://localhost/visual/index.html", "http://tauri.localhost/visual/index.html", "about:srcdoc", "about:blank"] {
            assert!(stays(u), "{u}");
        }
        for u in ["https://example.com/", "tauri://localhost/panel/index.html", "tauri://localhost/visual/index.html/../../panel/index.html", "file:///etc/hosts", "data:text/html,x", "javascript:1", ""] {
            assert!(!stays(u), "{u}");
        }
    }

    #[test]
    fn stuck_after_three_missed_beats() {
        let mut w = Watch::new();
        w.alive(1_000);
        assert!(!w.stuck(3_900));
        assert!(w.stuck(4_100));
    }

    #[test]
    fn covered_or_asleep_is_not_stuck() {
        let mut w = Watch::new();
        w.alive(1_000);
        w.asleep(true, 1_500);
        assert!(!w.stuck(60_000));
        w.asleep(false, 60_000);
        assert!(!w.stuck(62_000));
        assert!(w.stuck(63_100));
    }

    #[test]
    fn nothing_running_is_not_stuck() {
        assert!(!Watch::new().stuck(1_000_000));
    }
}
