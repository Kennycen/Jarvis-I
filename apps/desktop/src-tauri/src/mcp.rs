// `jarvis mcp`: another AI app (Claude Code, Codex, Cursor) starts the program this way to use the Jarvis that is running.
// No window and no second Jarvis: this hands over to the bundled Node with a small script (agent/src/connections/mcpbridge.mjs)
// that talks to the other app over stdin and stdout. Whether it may do anything is decided in the running app.

use super::{helper_binary, sidecar::find_node};
use std::path::{Path, PathBuf};
use std::process::Command;

const SCRIPT: &str = "mcpbridge.mjs";

/// Only as the first word: `--talk` and the other flags are for the running app.
pub fn asked(args: &[String]) -> bool {
    args.get(1).is_some_and(|a| a == "mcp")
}

/// Where the script can be, next to the program: in the Mac app, next to it (Windows), or where a Linux package puts it.
fn places(exe: &Path) -> Vec<PathBuf> {
    let Some(dir) = exe.parent() else { return Vec::new() };
    ["../Resources/sidecar", "sidecar", "../lib/Jarvis/sidecar"].iter().map(|p| dir.join(p).join(SCRIPT)).collect()
}

fn script() -> Option<PathBuf> {
    // A link to the program (someone's own ~/bin) leads to the real one.
    let exe = std::env::current_exe().ok().map(|p| p.canonicalize().unwrap_or(p))?;
    let bundled = places(&exe).into_iter().find(|p| p.is_file());
    #[cfg(debug_assertions)]
    return Some(bundled.unwrap_or_else(|| PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../agent/src/connections/mcpbridge.mjs"))));
    #[cfg(not(debug_assertions))]
    bundled
}

/// Becomes the bridge; ends when the other app closes it. stdout belongs to the protocol, so problems go to stderr.
pub fn run() -> ! {
    let (Some(node), Some(script)) = (find_node(), script()) else {
        eprintln!("Jarvis is missing a part; reinstall it.");
        std::process::exit(1);
    };
    let mut cmd = Command::new(node);
    cmd.arg(script).env("JARVIS_VERSION", env!("CARGO_PKG_VERSION")).env("JARVIS_HANDS", helper_binary("jarvis-hands").unwrap_or_default());
    #[cfg(unix)]
    let failed = std::os::unix::process::CommandExt::exec(&mut cmd);
    #[cfg(not(unix))]
    let failed = match cmd.status() {
        Ok(s) => std::process::exit(s.code().unwrap_or(1)),
        Err(e) => e,
    };
    eprintln!("Jarvis couldn't start: {failed}");
    std::process::exit(1);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_word_itself() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(asked(&args(&["/Applications/Jarvis.app/Contents/MacOS/jarvis", "mcp"])));
        for a in [&["jarvis"][..], &["jarvis", "--mcp"], &["jarvis", "--talk", "mcp"], &["mcp"], &["jarvis", "mcpx"]] {
            assert!(!asked(&args(a)), "{a:?}");
        }
    }

    #[test]
    fn found_in_the_mac_app() {
        let p = places(Path::new("/Applications/Jarvis.app/Contents/MacOS/jarvis"));
        assert_eq!(p[0], Path::new("/Applications/Jarvis.app/Contents/MacOS/../Resources/sidecar/mcpbridge.mjs"));
    }
}
