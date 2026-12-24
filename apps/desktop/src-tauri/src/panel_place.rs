//! Where the panel goes and how big it is: numbers only, so every screen layout can be tested without a window.
//! All values are in the pixels of the screen it opens on.

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Rect {
    pub fn middle(&self) -> (f64, f64) {
        (self.x + self.w / 2.0, self.y + self.h / 2.0)
    }
}

/// A `w` by `h` panel with its middle at `at`, kept inside `area` (the part of the screen apps may use) with `margin`
/// around it. Taller or wider than fits: it shrinks to fit.
pub fn place(area: Rect, at: (f64, f64), (w, h): (f64, f64), margin: f64) -> Rect {
    let w = w.min(area.w - 2.0 * margin).max(1.0);
    let h = h.min(area.h - 2.0 * margin).max(1.0);
    let keep = |want: f64, from: f64, room: f64, size: f64| want.clamp(from + margin, (from + room - size - margin).max(from + margin));
    Rect { x: keep(at.0 - w / 2.0, area.x, area.w, w), y: keep(at.1 - h / 2.0, area.y, area.h, h), w, h }
}

/// The size to open at: the one the user left it at, else `default`, and never smaller than `min`.
pub fn wanted(saved: Option<(f64, f64)>, default: (f64, f64), min: (f64, f64)) -> (f64, f64) {
    let (w, h) = saved.unwrap_or(default);
    (w.max(min.0), h.max(min.1))
}

/// The saved size as text, and back. Anything that isn't a real size counts as none saved.
pub fn write_size((w, h): (f64, f64)) -> String {
    serde_json::json!({ "w": w.round(), "h": h.round() }).to_string()
}
pub fn read_size(text: &str) -> Option<(f64, f64)> {
    let v: serde_json::Value = serde_json::from_str(text).ok()?;
    let side = |k: &str| v.get(k)?.as_f64().filter(|n| *n >= 1.0);
    Some((side("w")?, side("h")?))
}

/// Tells the user's own resizing from mine: a window shrunk to fit a small screen isn't a size they picked.
pub struct Sizer {
    set: (f64, f64),
    user: bool,
}

impl Sizer {
    pub const fn new() -> Self {
        Sizer { set: (0.0, 0.0), user: false }
    }
    /// I gave the window this size.
    pub fn placed(&mut self, size: (f64, f64)) {
        *self = Sizer { set: size, user: false };
    }
    /// The window has this size now. True when that's the user's doing.
    pub fn resized(&mut self, (w, h): (f64, f64)) -> bool {
        self.user = self.user || (w - self.set.0).abs() > 1.0 || (h - self.set.1).abs() > 1.0;
        self.user
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LAPTOP: Rect = Rect { x: 0.0, y: 33.0, w: 1512.0, h: 860.0 };

    #[test]
    fn it_opens_in_the_middle_of_the_usable_area() {
        assert_eq!(place(LAPTOP, LAPTOP.middle(), (520.0, 400.0), 8.0), Rect { x: 496.0, y: 263.0, w: 520.0, h: 400.0 });
    }

    #[test]
    fn on_a_second_screen_it_stays_on_that_screen() {
        for x in [-1920.0, 1512.0] {
            let second = Rect { x, y: -200.0, w: 1920.0, h: 1055.0 };
            let r = place(second, second.middle(), (520.0, 400.0), 8.0);
            assert_eq!(r.middle(), second.middle());
        }
    }

    #[test]
    fn a_retina_screen_gives_the_same_place_in_twice_the_pixels() {
        let two = |r: Rect| Rect { x: r.x * 2.0, y: r.y * 2.0, w: r.w * 2.0, h: r.h * 2.0 };
        let one = place(LAPTOP, LAPTOP.middle(), (520.0, 400.0), 8.0);
        assert_eq!(place(two(LAPTOP), two(LAPTOP).middle(), (1040.0, 800.0), 16.0), two(one));
    }

    #[test]
    fn a_small_screen_shrinks_it_to_fit() {
        let small = Rect { x: 0.0, y: 0.0, w: 500.0, h: 380.0 };
        assert_eq!(place(small, small.middle(), (560.0, 560.0), 8.0), Rect { x: 8.0, y: 8.0, w: 484.0, h: 364.0 });
    }

    #[test]
    fn growing_near_an_edge_it_moves_in_instead_of_leaving_the_screen() {
        // Dragged to the bottom right corner, then switched to the bigger settings view.
        let r = place(LAPTOP, (1400.0, 850.0), (560.0, 560.0), 8.0);
        assert_eq!((r.x + r.w, r.y + r.h), (1504.0, 885.0));
    }

    #[test]
    fn it_opens_at_the_size_it_was_left_at() {
        assert_eq!(wanted(None, (760.0, 700.0), (480.0, 500.0)), (760.0, 700.0));
        assert_eq!(wanted(Some((1100.0, 820.0)), (760.0, 700.0), (480.0, 500.0)), (1100.0, 820.0));
        assert_eq!(wanted(Some((100.0, 9000.0)), (760.0, 700.0), (480.0, 500.0)), (480.0, 9000.0), "never too small to use");
    }

    #[test]
    fn a_saved_size_survives_a_restart_and_a_broken_file_is_ignored() {
        assert_eq!(read_size(&write_size((1100.0, 820.0))), Some((1100.0, 820.0)));
        for bad in ["", "{}", "[1]", r#"{"w":"a","h":2}"#, r#"{"w":-5,"h":600}"#, r#"{"w":0,"h":0}"#] {
            assert_eq!(read_size(bad), None, "{bad}");
        }
    }

    #[test]
    fn only_a_size_the_user_picked_is_kept() {
        let mut s = Sizer::new();
        s.placed((484.0, 364.0)); // shrunk to fit a small screen
        assert!(!s.resized((484.4, 364.0)), "my own change");
        assert!(s.resized((600.0, 520.0)), "theirs");
        assert!(s.resized((484.0, 364.0)), "and theirs still when they drag it back");
        s.placed((760.0, 700.0));
        assert!(!s.resized((760.0, 700.0)), "opened again");
    }
}
