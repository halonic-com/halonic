//! How long each step of Studio's start and a workspace's open took, in
//! `shell.log` (HAL-19531). Opening a recent workspace right after Studio
//! starts waited about 20 s on Windows; these lines show which step the
//! time went to, in the built app, where there is no console.
//!
//! A line holds step names and whole milliseconds only, never a path, a
//! workspace's name or a message, so a person can attach the log to a
//! report as it is.

use std::fmt::Write as _;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::webview::PageLoadEvent;
use tauri::{Manager, Runtime, Webview};

/// Where the timing lines come from in `shell.log`.
const SOURCE: &str = "timings";

/// The steps of one start or open, each with how long it took.
#[derive(Debug)]
pub struct StepTimes {
    began: Instant,
    last: Instant,
    steps: Vec<(&'static str, Duration)>,
}

impl StepTimes {
    /// Starts timing at `now`.
    pub fn starting_at(now: Instant) -> Self {
        Self {
            began: now,
            last: now,
            steps: Vec::new(),
        }
    }

    /// Runs `step` and notes how long it took under `name`.
    pub fn timed<T>(&mut self, name: &'static str, step: impl FnOnce() -> T) -> T {
        let result = step();
        self.ended(name, Instant::now());
        result
    }

    /// Notes that the step `name` ended at `now`: it took the time since
    /// the step before it ended.
    pub fn ended(&mut self, name: &'static str, now: Instant) {
        self.steps
            .push((name, now.saturating_duration_since(self.last)));
        self.last = now;
    }

    /// One line for the log: `what`, then each step and the whole, as
    /// `wsl 812 ms, start 4000 ms (4812 ms in all)`. `what` is a fixed
    /// text, so no path or error message can reach the line.
    pub fn line(&self, what: &'static str) -> String {
        let mut line = format!("{what}:");
        for (index, (name, took)) in self.steps.iter().enumerate() {
            let comma = if index == 0 { "" } else { "," };
            let _ = write!(line, "{comma} {name} {} ms", millis(*took));
        }
        let all = self.last.saturating_duration_since(self.began);
        let _ = write!(line, " ({} ms in all)", millis(all));
        line
    }
}

/// The line for a start that is ready `since_page_loaded` after the page
/// loaded, or `None` when the page's load wasn't noted.
pub fn ready_line(since_page_loaded: Option<Duration>) -> Option<String> {
    since_page_loaded.map(|took| {
        format!(
            "Studio's start was ready {} ms after the page loaded",
            millis(took)
        )
    })
}

/// The line for a window's `engine_open`: when it was asked, counted from
/// the page's load, and how long the engine took to answer, or to be
/// refused with the refusal's fixed `kind`, such as `engine_failed`.
#[cfg(desktop)]
pub fn engine_open_line(
    asked_after_page_load: Option<Duration>,
    took: Duration,
    refused: Option<&'static str>,
) -> String {
    let asked = asked_after_page_load.map_or_else(String::new, |asked| {
        format!(", asked {} ms after the page loaded", millis(asked))
    });
    match refused {
        None => format!("a window's engine answered in {} ms{asked}", millis(took)),
        Some(kind) => format!(
            "a window's engine was refused ({kind}) after {} ms{asked}",
            millis(took)
        ),
    }
}

/// The shell's start and its first page's load (HAL-21487): the time from
/// a double-click until the page has loaded, Tauri's and WebView2's cold
/// start included, which no other line covers. Only the first page counts.
#[derive(Debug)]
pub struct ShellStart {
    first_page: Mutex<FirstPage>,
}

#[derive(Debug)]
enum FirstPage {
    /// No page has started loading since the shell started.
    Waiting(Instant),
    /// The page in the webview `label` is loading.
    Loading { label: String, times: StepTimes },
    /// The first page's line is written.
    Written,
}

impl ShellStart {
    /// The shell started at `now`.
    pub fn at(now: Instant) -> Self {
        Self {
            first_page: Mutex::new(FirstPage::Waiting(now)),
        }
    }

    /// The page in the webview `label` started loading at `now`: the
    /// `webview` step ends, if no page started before it.
    pub fn page_started(&self, label: &str, now: Instant) {
        let mut first = self
            .first_page
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let FirstPage::Waiting(began) = *first else {
            return;
        };
        let mut times = StepTimes::starting_at(began);
        times.ended("webview", now);
        *first = FirstPage::Loading {
            label: label.to_owned(),
            times,
        };
    }

    /// The page in the webview `label` finished loading at `now`: the line
    /// for the first page, once, as `the first page loaded after the shell
    /// started: webview 900 ms, page 300 ms (1200 ms in all)`.
    pub fn page_finished(&self, label: &str, now: Instant) -> Option<String> {
        let mut first = self
            .first_page
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let FirstPage::Loading {
            label: loading,
            times,
        } = &mut *first
        else {
            return None;
        };
        if loading != label {
            return None;
        }
        times.ended("page", now);
        let line = times.line("the first page loaded after the shell started");
        *first = FirstPage::Written;
        Some(line)
    }
}

/// A page in `webview` started or finished loading: notes it for the
/// first page's line, and writes that line once the page has loaded.
pub fn page_load<R: Runtime>(webview: &Webview<R>, event: PageLoadEvent) {
    let Some(start) = webview.try_state::<ShellStart>() else {
        return;
    };
    let now = Instant::now();
    match event {
        PageLoadEvent::Started => start.page_started(webview.label(), now),
        PageLoadEvent::Finished => {
            if let Some(line) = start.page_finished(webview.label(), now) {
                record(line);
            }
        }
    }
}

/// Writes `line` to `shell.log`.
pub fn record(line: String) {
    halonic_shell_log::record(SOURCE, line);
}

fn millis(took: Duration) -> u128 {
    took.as_millis()
}

#[cfg(test)]
#[path = "open_timings_tests.rs"]
mod tests;
