# Decision: the feedback shortcut reads the screen on macOS with ScreenCaptureKit, only once Screen Recording is allowed

- Task: HAL-18817
- Approval: Liam approved the crate and the plan on HAL-22193 (https://paperclip.halonic.com/HAL/issues/HAL-22193), a follow-up to his condition on HAL-18781. Julian reviews the security and Liam signs this note in review.
- Kind: internal
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:6a1QR4ik2qWw0a/4dnYyXZxQafSj1CyYlAMH87Flbyp64ki84n36MpiPANm0TPe1uTPYi8c1RRmx5OCqfCDtCw==

## What changes

Until now `halonic-screen-still` refused macOS as unavailable, because CoreGraphics' capture is obsolete from macOS 15 on. On macOS 14 and later it now takes the still with ScreenCaptureKit.

- **One still, of the window's own area, only on the key press.** Nothing about when a still is taken changes. `take` still reads the area of the focused Studio window once, in memory, never in a file. On macOS it asks ScreenCaptureKit for that display only, cropped to the window and sized to its device pixels, without the cursor.
- **Taking a still never asks for Screen Recording.** `take` first reads the setting with `CGPreflightScreenCaptureAccess`, which shows no prompt. Without the permission it refuses with the new `StillError::NoPermission`. Only the new `request_access()` asks macOS, and only Studio's explainer button will call it (next PR, sketch on HAL-18562 section 4). A test pins that `take` without access neither reads the screen nor asks.
- **Until the explainer comes, macOS without the permission looks as it does today.** A press opens the "can't take a screenshot on this system" window and shows no system prompt. Once the person has allowed Halonic Studio under Screen & System Audio Recording, the shortcut shows the frozen screen.
- **macOS before 14 stays unavailable.** It is checked at run time with `available!`, and `SCScreenshotManager` is never called there.
- **A missing answer can't hang the shell.** `take` waits for ScreenCaptureKit for at most 5 seconds. An answer that comes later only fails its send: the channel is closed, and dropping the answer releases its image. No panic, no leak.
- **`ScreenArea` gains the window's scale factor.** macOS places displays in points, and only the window knows its own scale. On two screens with different scales, device pixels alone can't tell which display the window is on.
- **One new crate:** `objc2-screen-capture-kit =0.3.2`, macOS only, `default-features = false`, with only the features it calls. Its licence is Zlib, Apache-2.0 or MIT, all allowed by `deny.toml`. `objc2`, `block2`, `objc2-foundation`, `objc2-core-foundation` and `objc2-core-graphics` were already in `Cargo.lock` through Tauri, pinned here to those versions, so the lock gains only this crate. It's a Cargo crate only: no page calls it, so there's no `tooling/check/dependencies.json` entry.
- **The `unsafe` stays in the macOS module,** and every block has a `// SAFETY:` comment, as in the Windows one.
- **The macOS CI job tests it.** The macOS job now runs `cargo test -p halonic-screen-still`. Without Screen Recording it checks that `take` refuses at once. With it, it checks a real still of the main display's corner.

## Covers

- .github/
- studio.src-tauri.crates.screen-still.screen-still
- studio.src-tauri.feedback-presses
