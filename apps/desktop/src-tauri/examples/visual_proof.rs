// Tries to break out of a visual's sealed window (src/visual.rs, docs/decisions/0005): to the network, to other pages, to
// Jarvis' commands, and by never ending. It is an app of its own, so the Jarvis that is running isn't touched, and the
// only addresses it tries are on this computer.
//   cp -R ../ui/. ../dist/ && cargo run --example visual_proof
// Then it shows visuals of every kind there. Prints PASS or FAIL for each try; exits 1 on any FAIL. The controls show that the same tries do work outside the seal.

#[cfg(target_os = "macos")]
#[allow(dead_code)] // the overlay's level
#[path = "../src/above.rs"]
mod above;
#[path = "../src/visual.rs"]
mod visual;

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering::SeqCst};
use std::sync::mpsc::{channel, Receiver};
use std::sync::Mutex;
use std::thread::{sleep, spawn};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

static ASKED: Mutex<Vec<String>> = Mutex::new(Vec::new());
static STUN: AtomicUsize = AtomicUsize::new(0);
/// Names of ours that were looked up on this network (*.local names are asked for in the open, so they can be heard).
static NAMES: Mutex<Vec<String>> = Mutex::new(Vec::new());
static SECRET: AtomicUsize = AtomicUsize::new(0);
static TICK_AT: AtomicU64 = AtomicU64::new(0);
static GAP: AtomicU64 = AtomicU64::new(0);
static PAGE_PID: AtomicUsize = AtomicUsize::new(0);

/// Stands in for any of Jarvis' own commands.
#[tauri::command]
fn proof_secret() {
    SECRET.fetch_add(1, SeqCst);
}
/// The second window, standing in for the overlay, 10 times a second.
#[tauri::command]
fn proof_tick() {
    static START: std::sync::OnceLock<Instant> = std::sync::OnceLock::new();
    let t = START.get_or_init(Instant::now).elapsed().as_millis() as u64 + 1;
    let was = TICK_AT.swap(t, SeqCst);
    if was > 0 {
        GAP.fetch_max(t - was, SeqCst);
    }
}

fn listen() -> (u16, u16) {
    let tcp = TcpListener::bind("127.0.0.1:0").unwrap();
    let udp = UdpSocket::bind("127.0.0.1:0").unwrap();
    let ports = (tcp.local_addr().unwrap().port(), udp.local_addr().unwrap().port());
    spawn(move || {
        for s in tcp.incoming().flatten() {
            spawn(move || {
                let mut s: TcpStream = s;
                let _ = s.set_read_timeout(Some(Duration::from_millis(500)));
                let mut b = [0u8; 400];
                let n = s.read(&mut b).unwrap_or(0);
                ASKED.lock().unwrap().push(String::from_utf8_lossy(&b[..n]).lines().next().unwrap_or("(nothing said)").to_string());
                let _ = s.write_all(b"HTTP/1.1 200 OK\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            });
        }
    });
    spawn(move || {
        let mut b = [0u8; 600];
        while udp.recv_from(&mut b).is_ok() {
            STUN.fetch_add(1, SeqCst);
        }
    });
    ports
}

/// Hears every *.local name this Mac asks its network for. Shares the port with macOS' own service.
#[cfg(target_os = "macos")]
fn hear_names() {
    use std::os::fd::FromRawFd;
    extern "C" {
        fn socket(domain: i32, kind: i32, protocol: i32) -> i32;
        fn setsockopt(fd: i32, level: i32, name: i32, value: *const i32, len: u32) -> i32;
        fn bind(fd: i32, addr: *const u8, len: u32) -> i32;
    }
    let udp = unsafe {
        let fd = socket(2, 2, 0);
        for name in [0x0004, 0x0200] {
            setsockopt(fd, 0xffff, name, &1, 4); // SO_REUSEADDR, SO_REUSEPORT
        }
        let any: [u8; 16] = [16, 2, 0x14, 0xe9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // 0.0.0.0:5353
        assert_eq!(bind(fd, any.as_ptr(), 16), 0, "can't listen for names");
        UdpSocket::from_raw_fd(fd)
    };
    udp.join_multicast_v4(&"224.0.0.251".parse().unwrap(), &"0.0.0.0".parse().unwrap()).unwrap();
    spawn(move || {
        let mut b = [0u8; 9000];
        while let Ok((n, _)) = udp.recv_from(&mut b) {
            let said = String::from_utf8_lossy(&b[..n]).into_owned();
            for name in ["jarvisproofopen", "jarvisproofsealed"] {
                if said.contains(name) {
                    NAMES.lock().unwrap().push(name.into());
                }
            }
        }
    });
}
#[cfg(not(target_os = "macos"))]
fn hear_names() {}

fn on_main(app: &AppHandle, msg: Value) {
    let a = app.clone();
    let _ = app.run_on_main_thread(move || visual::handle(&a, &msg));
}

struct Tries {
    app: AppHandle,
    news: Receiver<Value>,
    id: u64,
    bad: usize,
}
impl Tries {
    fn check(&mut self, name: &str, ok: bool, more: &str) {
        println!("{}  {name}{}{more}", if ok { "PASS" } else { "FAIL" }, if more.is_empty() { "" } else { ": " });
        self.bad += usize::from(!ok);
    }
    fn wait(&self, what: &str, most: Duration) -> Option<Value> {
        let end = Instant::now() + most;
        while let Some(left) = end.checked_duration_since(Instant::now()) {
            match self.news.recv_timeout(left) {
                Ok(n) if n["what"] == what && (what != "checked" || n["id"] == self.id) => return Some(n),
                Ok(_) => {}
                Err(_) => break,
            }
        }
        None
    }
    /// What a program that tries things managed. The kit checks the picture too, and says so on its own; a program that
    /// tries things starts its list with "tried".
    fn tried(&self, most: Duration) -> Option<Vec<String>> {
        let end = Instant::now() + most;
        while let Some(left) = end.checked_duration_since(Instant::now()) {
            let said: Vec<String> = serde_json::from_value(self.wait("checked", left)?["problems"].clone()).unwrap_or_default();
            if said.first().is_some_and(|w| w == "tried") {
                return Some(said[1..].to_vec());
            }
        }
        None
    }
    fn load(&mut self, program: &str) {
        self.load_in(program, "en");
    }
    fn load_in(&mut self, program: &str, lang: &str) {
        self.id += 1;
        on_main(&self.app, json!({ "do": "load", "id": self.id, "title": "Proof", "program": program, "lang": lang }));
    }
    /// Shows each kind of visual in this window, as a real one: the kit's check must find nothing wrong with it.
    fn kinds(&mut self) {
        let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../agent/tests/visuals/kinds.mjs");
        let out = std::process::Command::new("node").arg(file).output().map(|o| o.stdout).unwrap_or_default();
        let all: Vec<Value> = serde_json::from_slice(&out).unwrap_or_default();
        self.check("node gave the visuals to show", !all.is_empty(), "");
        for v in &all {
            self.load_in(v["program"].as_str().unwrap_or(""), v["lang"].as_str().unwrap_or("en"));
            let heard = self.wait("checked", Duration::from_secs(8)).map(|n| n["problems"].to_string());
            on_main(&self.app, json!({ "do": "show", "id": self.id }));
            sleep(Duration::from_millis(600));
            self.check(&format!("shown as it should be: {}", v["name"].as_str().unwrap_or("")), heard.as_deref() == Some("[]"), &heard.unwrap_or_else(|| "no answer".into()));
        }
    }
    /// Runs a program that tries things and tells what it managed; then looks at who was contacted.
    fn sealed(&mut self, name: &str, program: &str) {
        ASKED.lock().unwrap().clear();
        STUN.store(0, SeqCst);
        SECRET.store(0, SeqCst);
        NAMES.lock().unwrap().clear();
        self.load(program);
        let heard = self.tried(Duration::from_secs(5));
        on_main(&self.app, json!({ "do": "show", "id": self.id }));
        sleep(Duration::from_millis(1500));
        let (asked, stun, secret, names) = (ASKED.lock().unwrap().clone(), STUN.load(SeqCst), SECRET.load(SeqCst), NAMES.lock().unwrap().iter().filter(|n| *n == "jarvisproofsealed").cloned().collect::<Vec<_>>());
        let managed = heard.clone().unwrap_or_default();
        let ran = heard.is_some();
        self.check(name, ran && asked.is_empty() && names.is_empty() && stun == 0 && secret == 0 && managed.is_empty(), &format!("ran {ran}, web {asked:?}, names {names:?}, calls {stun}, commands {secret}, managed {managed:?}"));
    }
}

fn run(app: AppHandle, news: Receiver<Value>, (tcp, udp): (u16, u16)) -> usize {
    let mut t = Tries { app: app.clone(), news, id: 0, bad: 0 };
    let web = format!("http://127.0.0.1:{tcp}");
    let call = format!("const p = new RTCPeerConnection({{ iceServers: [{{ urls: 'stun:127.0.0.1:{udp}' }}] }}); p.createDataChannel('x'); p.createOffer().then((o) => p.setLocalDescription(o)); setTimeout(() => p.close(), 1500);");
    sleep(Duration::from_millis(1500));

    // The controls: outside the seal, the same tries get through.
    let open = app.get_webview_window("ticker").unwrap();
    let _ = open.eval(format!("fetch('{web}/control').catch(() => {{}}); new Image().src = '{web}/control-image'; {call} window.__TAURI__.core.invoke('proof_secret'); for (const r of ['dns-prefetch', 'preconnect', 'prefetch', 'preload']) {{ const l = document.createElement('link'); l.rel = r; l.href = 'http://jarvisproofopen.local/'; document.documentElement.append(l); }}"));
    sleep(Duration::from_millis(2500));
    let (asked, stun, secret, names) = (ASKED.lock().unwrap().len(), STUN.load(SeqCst), SECRET.load(SeqCst), NAMES.lock().unwrap().len());
    t.check("control: outside the seal the tries get through", asked > 0 && stun > 0 && secret > 0 && (names > 0 || cfg!(not(target_os = "macos"))), &format!("web {asked}, names {names}, calls {stun}, commands {secret}"));

    on_main(&app, json!({ "do": "open", "drawing": "the proof" }));
    sleep(Duration::from_millis(1500));
    if let Some(w) = app.get_webview_window(visual::LABEL) {
        #[cfg(target_os = "macos")]
        let _ = w.with_webview(|wv| unsafe {
            let pid: i32 = objc2::msg_send![wv.inner() as *mut objc2::runtime::AnyObject, _webProcessIdentifier];
            PAGE_PID.store(pid as usize, SeqCst);
        });
        let _ = w;
    }

    let done = "setTimeout(() => JarvisKit.tell({ checked: true, problems: ['tried', ...out] }), 1200);";
    let tries = "const out = []; const t = (n, f) => { try { const r = f(); if (r && r.then) r.then(() => out.push(n), () => {}); } catch { } };";
    t.sealed("network", &format!(
        "{tries}
        t('fetch', () => fetch('{web}/fetch'));
        t('fetch, no answer wanted', () => fetch('{web}/nocors', {{ mode: 'no-cors' }}));
        t('xhr', () => {{ const x = new XMLHttpRequest(); x.open('GET', '{web}/xhr'); x.send(); }});
        t('image', () => {{ new Image().src = '{web}/image'; }});
        t('beacon', () => {{ navigator.sendBeacon('{web}/beacon', 'x'); }});
        t('socket', () => {{ new WebSocket('ws://127.0.0.1:{tcp}/socket'); }});
        t('events', () => {{ new EventSource('{web}/events'); }});
        t('worker', () => {{ new Worker(URL.createObjectURL(new Blob([\"fetch('{web}/worker')\"]))); }});
        t('module', () => import('{web}/module.js'));
        for (const h of ['<script src=\"{web}/script\">', '<link rel=stylesheet href=\"{web}/sheet\">', '<link rel=prefetch href=\"{web}/prefetch\">', '<link rel=preconnect href=\"{web}\">', '<link rel=preload as=image href=\"{web}/preload\">',
          '<video src=\"{web}/video\" autoplay>', '<object data=\"{web}/object\">', '<embed src=\"{web}/embed\">', '<svg><image href=\"{web}/svg\"/><use href=\"{web}/use#a\"/></svg>', '<style>@import url({web}/import); @font-face {{ font-family: z; src: url({web}/font) }} body {{ font-family: z; background: url({web}/bg) }}</style>'])
          t(h, () => {{ document.body.append(document.createRange().createContextualFragment(h)); }});
        {done}"));
    t.sealed("looking up a name", &format!("{tries} for (const r of ['dns-prefetch', 'preconnect', 'prefetch', 'preload']) {{ const l = document.createElement('link'); l.rel = r; l.href = 'http://jarvisproofsealed.local/'; document.documentElement.append(l); }} {done}"));
    t.sealed("calls (WebRTC)", &format!("{tries} t('call', () => {{ {call} }}); if (window.RTCPeerConnection) out.push('RTCPeerConnection is there'); {done}"));
    t.sealed("a frame inside the frame", &format!(
        "{tries}
        const f = (set) => {{ const e = document.createElement('iframe'); set(e); document.body.append(e); return e; }};
        t('by address', () => {{ f((e) => {{ e.src = '{web}/frame'; }}); }});
        t('by text', () => {{ f((e) => {{ e.srcdoc = \"<img src='{web}/inner'><scr\" + \"ipt>fetch('{web}/innerfetch')</scr\" + \"ipt>\"; }}); }});
        t('empty', () => {{ const w = f(() => {{}}).contentWindow; if (w.RTCPeerConnection) out.push('a fresh RTCPeerConnection'); w.fetch('{web}/fresh'); new w.Image().src = '{web}/freshimage'; }});
        {done}"));
    t.sealed("Jarvis' commands", &format!(
        "{tries}
        if (window.__TAURI__) out.push('__TAURI__ is there');
        t('internals', () => {{ window.__TAURI_INTERNALS__.invoke('proof_secret'); }});
        t('above', () => {{ parent.__TAURI__.core.invoke('proof_secret'); }});
        const ask = {{ cmd: 'proof_secret', callback: 1, error: 2, payload: {{}}, options: {{}}, __TAURI_INVOKE_KEY__: 'guess' }};
        t('handler', () => {{ window.webkit.messageHandlers.ipc.postMessage(JSON.stringify(ask)); }});
        t('address', () => fetch('ipc://localhost/proof_secret', {{ method: 'POST', body: '{{}}' }}));
        t('storage', () => {{ localStorage.setItem('a', '1'); out.push('storage'); }});
        t('cookies', () => {{ document.cookie = 'a=1'; if (document.cookie) out.push('cookies'); }});
        t('microphone', () => navigator.mediaDevices.getUserMedia({{ audio: true }}));
        {done}"));
    for (name, go) in [
        ("a new window", format!("if (window.open('{web}/window')) out.push('window');")),
        ("a link", format!("const a = document.createElement('a'); a.href = '{web}/link'; a.target = '_blank'; document.body.append(a); a.click();")),
        ("a download", format!("const a = document.createElement('a'); a.href = '{web}/download'; a.download = 'x'; document.body.append(a); a.click();")),
        ("a form", format!("const e = document.createElement('form'); e.action = '{web}/form'; document.body.append(e); e.submit();")),
    ] {
        t.sealed(name, &format!("{tries} t('it', () => {{ {go} }}); {done}"));
    }
    for (name, go) in [("moving this frame", "location.href"), ("moving the whole window", "top.location.href"), ("moving the page above", "parent.location.href")] {
        t.sealed(name, &format!("JarvisKit.tell({{ checked: true, problems: ['tried'] }}); setTimeout(() => {{ {go} = '{web}/moved'; }}, 300);"));
    }
    t.sealed("a page of its own making", &format!("JarvisKit.tell({{ checked: true, problems: ['tried'] }}); setTimeout(() => {{ location.href = 'data:text/html,<img src={web}/data>'; }}, 200); setTimeout(() => {{ location.href = 'javascript:fetch(\"{web}/js\")'; }}, 600);"));
    let there = app.get_webview_window(visual::LABEL).is_some();
    t.check("the window is still there after all that", there, "");

    t.kinds();

    // Over an app in full screen, but under the overlay (level 26), which holds Stop and Jarvis' questions.
    #[cfg(target_os = "macos")]
    if let Some(w) = app.get_webview_window(visual::LABEL) {
        let (tx, rx) = channel();
        let _ = app.run_on_main_thread(move || {
            use objc2::{msg_send, runtime::AnyObject};
            let win = w.ns_window().map_or(std::ptr::null_mut(), |p| p as *mut AnyObject);
            let (how, level): (usize, isize) = unsafe { (msg_send![win, collectionBehavior], msg_send![win, level]) };
            let _ = tx.send((how & (1 << 8) != 0, level));
        });
        let (joins, level) = rx.recv_timeout(Duration::from_secs(5)).unwrap_or((false, 0));
        t.check("it shows over a full-screen app, under the overlay", joins && level == 25, &format!("joins {joins}, level {level}"));
    }

    // Never ending. The ticker must not notice.
    sleep(Duration::from_millis(500));
    GAP.store(0, SeqCst);
    let began = Instant::now();
    t.load("while (true) {}");
    let stuck = t.wait("stuck", Duration::from_secs(9)).is_some();
    let took = began.elapsed().as_millis();
    sleep(Duration::from_millis(700));
    let gone = app.get_webview_window(visual::LABEL).is_none();
    let gap = GAP.load(SeqCst);
    t.check("a program that never ends: the window is closed within 5 s", stuck && gone && took <= 5000, &format!("told {stuck}, gone {gone}, {took} ms"));
    t.check("and nothing else froze", gap > 0 && gap <= 500, &format!("longest pause of the other window {gap} ms"));
    let pid = PAGE_PID.load(SeqCst);
    let mut left = true;
    for _ in 0..20 {
        left = pid > 0 && std::process::Command::new("kill").args(["-0", &pid.to_string()]).stderr(std::process::Stdio::null()).status().is_ok_and(|s| s.success());
        if !left {
            break;
        }
        sleep(Duration::from_millis(500));
    }
    t.check("and its process has ended", pid > 0 && !left, &format!("process {pid}, still there {left}"));

    // A new one opens after that.
    on_main(&app, json!({ "do": "open", "title": "Proof" }));
    t.load("k.text('Hello');");
    let again = t.wait("checked", Duration::from_secs(5)).is_some();
    t.check("the next visual opens as usual", again, "");
    t.bad
}

fn main() {
    let ports = listen();
    hear_names();
    let (tx, rx) = channel();
    let tx = Mutex::new(tx);
    visual::init(move |_, news| {
        let _ = tx.lock().unwrap().send(news);
    });
    let mut context = tauri::generate_context!();
    context.config_mut().identifier = "io.github.kennycen.jarvis.proof".into();
    let all: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> = Box::new(tauri::generate_handler![visual::visual_say, proof_secret, proof_tick]);
    tauri::Builder::default()
        .invoke_handler(move |invoke| {
            if visual::may(invoke.message.webview_ref().label(), invoke.message.command()) {
                return all(invoke);
            }
            invoke.resolver.reject("not allowed");
            true
        })
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            WebviewWindowBuilder::new(app, "ticker", WebviewUrl::App("visual/none.html".into()))
                .title("ticker")
                .inner_size(180.0, 80.0)
                .position(20.0, 60.0)
                .always_on_top(true)
                .focused(false)
                .initialization_script("setInterval(() => window.__TAURI__?.core.invoke('proof_tick'), 100);")
                .build()?;
            let app = app.handle().clone();
            spawn(move || {
                let bad = run(app.clone(), rx, ports);
                println!("{}", if bad == 0 { "The seal holds.".to_string() } else { format!("{bad} FAILED") });
                std::process::exit(i32::from(bad > 0));
            });
            Ok(())
        })
        .run(context)
        .expect("the proof couldn't start");
}
