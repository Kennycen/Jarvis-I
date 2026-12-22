//! Where the panel goes: numbers only, so every screen layout can be tested without a window.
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
}
