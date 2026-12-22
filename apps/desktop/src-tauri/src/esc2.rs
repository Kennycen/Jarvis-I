// Esc twice stops everything. A pure state machine beside tap.rs, fed whether Esc is down on every beat of the shell's
// cursor loop (main.rs), so other apps keep their Esc and it is tested without a keyboard.

/// The second press has to start within this long of the first one.
const TWICE_MS: u64 = 1000;
/// A press counts once it has been down for this many beats: Jarvis' own key events go down and up faster than that.
const HELD_BEATS: u8 = 2;

pub struct Esc2 {
    /// How many beats it has been down, and since when.
    beats: u8,
    since: u64,
    /// When the press before this one started.
    first: Option<u64>,
}

impl Esc2 {
    pub const fn new() -> Self {
        Esc2 { beats: 0, since: 0, first: None }
    }

    /// One beat. True once, as soon as the second press counts (not when it comes up: stopping can't wait).
    pub fn step(&mut self, down: bool, now_ms: u64) -> bool {
        if !down {
            self.beats = 0;
            return false;
        }
        if self.beats == 0 {
            self.since = now_ms;
        }
        if self.beats >= HELD_BEATS {
            return false; // this press was counted already, however long it is held
        }
        self.beats += 1;
        if self.beats < HELD_BEATS {
            return false;
        }
        let twice = self.first.is_some_and(|t| self.since.saturating_sub(t) <= TWICE_MS);
        self.first = if twice { None } else { Some(self.since) };
        twice
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Plays presses (down at, up at) on 8 ms beats up to `end`; when it fired.
    fn play(presses: &[(u64, u64)], end: u64) -> Vec<u64> {
        let mut e = Esc2::new();
        (0..end).step_by(8).filter(|t| e.step(presses.iter().any(|(a, b)| a <= t && t < b), *t)).collect()
    }

    #[test]
    fn two_quick_presses_fire_once_on_the_second() {
        assert_eq!(play(&[(80, 160), (400, 480)], 3000), vec![408]);
    }
    #[test]
    fn one_press_or_a_long_hold_never_fires() {
        assert!(play(&[(80, 160)], 3000).is_empty());
        assert!(play(&[(80, 2900)], 3000).is_empty());
    }
    #[test]
    fn too_far_apart_is_two_single_presses() {
        assert!(play(&[(80, 160), (1200, 1280)], 3000).is_empty());
        // ...and the later one can still start a pair.
        assert_eq!(play(&[(80, 160), (1200, 1280), (1600, 1680)], 3000).len(), 1);
    }
    #[test]
    fn a_third_press_starts_over() {
        assert_eq!(play(&[(80, 160), (320, 400), (560, 640)], 3000).len(), 1);
        assert_eq!(play(&[(80, 160), (320, 400), (560, 640), (800, 880)], 3000).len(), 2);
    }
    #[test]
    fn a_blip_shorter_than_two_beats_is_not_a_person() {
        assert!(play(&[(80, 88), (400, 408)], 3000).is_empty());
        assert!(play(&[(80, 160), (400, 408)], 3000).is_empty());
    }
}
