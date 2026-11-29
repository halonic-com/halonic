//! Requirement `open-timings`: each step's name and milliseconds, the
//! whole, and nothing else.

use std::time::{Duration, Instant};

use super::{ShellStart, StepTimes, engine_open_line, ready_line};

#[test]
fn names_each_step_with_its_milliseconds_and_the_whole() {
    let began = Instant::now();
    let mut times = StepTimes::starting_at(began);
    times.ended("wsl", began + Duration::from_millis(812));
    times.ended("start", began + Duration::from_millis(4812));
    assert_eq!(
        times.line("the agent host started in the distro"),
        "the agent host started in the distro: wsl 812 ms, start 4000 ms (4812 ms in all)"
    );
}

#[test]
fn a_timed_step_returns_what_it_returned() {
    let mut times = StepTimes::starting_at(Instant::now());
    let answer = times.timed("copy", || 42);
    assert_eq!(answer, 42);
    assert!(times.line("copied").starts_with("copied: copy "));
}

#[test]
fn says_when_the_start_was_ready_only_once_the_page_load_is_known() {
    assert_eq!(
        ready_line(Some(Duration::from_millis(9001))).as_deref(),
        Some("Studio's start was ready 9001 ms after the page loaded")
    );
    assert_eq!(ready_line(None), None);
}

#[test]
fn says_how_long_the_engine_took_and_when_it_was_asked() {
    assert_eq!(
        engine_open_line(
            Some(Duration::from_millis(12_000)),
            Duration::from_millis(3_250),
            None
        ),
        "a window's engine answered in 3250 ms, asked 12000 ms after the page loaded"
    );
    assert_eq!(
        engine_open_line(None, Duration::from_millis(2), None),
        "a window's engine answered in 2 ms"
    );
}

#[test]
fn says_how_long_a_refused_or_timed_out_engine_open_took() {
    assert_eq!(
        engine_open_line(
            Some(Duration::from_millis(1_500)),
            Duration::from_millis(60_000),
            Some("engine_failed")
        ),
        "a window's engine was refused (engine_failed) after 60000 ms, asked 1500 ms after the page loaded"
    );
}

#[test]
fn times_the_first_page_from_the_shells_start_once() {
    let began = Instant::now();
    let start = ShellStart::at(began);
    start.page_started("main", began + Duration::from_millis(900));
    assert_eq!(
        start.page_finished("other", began + Duration::from_millis(1_000)),
        None
    );
    assert_eq!(
        start
            .page_finished("main", began + Duration::from_millis(1_200))
            .as_deref(),
        Some(
            "the first page loaded after the shell started: webview 900 ms, page 300 ms (1200 ms in all)"
        )
    );
    start.page_started("main", began + Duration::from_millis(5_000));
    assert_eq!(
        start.page_finished("main", began + Duration::from_millis(5_100)),
        None
    );
}

#[test]
fn a_page_that_finished_without_starting_writes_no_line() {
    let start = ShellStart::at(Instant::now());
    assert_eq!(start.page_finished("main", Instant::now()), None);
}
