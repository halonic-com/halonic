# Decision: a 568px phone keeps its top bar and bottom navigation on screen

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22592 (the look owner's design decision in the task, finding 1 of the 0.2.1 look check on HAL-22563; Liam signs this note with the pull request)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:DOKQckYtRMRAv85kebd8YVD01Qx4+RtY28kWUF4cEZJRPZmreVW8nNhP9cY92jEgYDTfFYQKuztAxFZZxomlAQ==
- Task: HAL-22592

## What changes

- The phone frame scrolled its top bar, page and bottom navigation as one column under the kit's `short` variant (36em, 576px at the default text size), a threshold made for a dialog's fixed header. On a 568px phone, an iPhone SE or a 667px one with Safari's toolbars up, the bottom navigation was off screen until the end of the page. The frame now does that only at 25em (400px) high or less, through a new kit variant `cramped`; between 25em and 36em the bars stay pinned and only the page scrolls, as on a taller phone. A dialog's `short` and the phone's badge rows (`shell.phone-notice-badges`) stay at 36em.
- The phone's toast follows the frame: it is fixed to the window's bottom only where the bars scroll away, so it is `phone:cramped:fixed` instead of `phone:short:fixed`.
- `shell.phone-bars` now states the rule and gains two examples (320 × 568 bars pinned, 320 × 380 one scrolling column).

## Why

The two bars take 57px each, so at 568px the page still has 454px between them: the bars are not short of room there. At 25em the page between them would get less than about 280px, so the column scrolling as one keeps its reason (400 % zoom, a phone held sideways). In em, like `short`, so it still follows the person's text size.

## Tests

No test was weakened, skipped or removed. The tests that named the variant now name `cramped` instead of `short`: `phone-bars.test.tsx`, the kit's `toast.test.tsx`, `toast-css.test.ts` (which now also checks 25em) and `toast-clear-of-focus.test.tsx`. In the e2e `kept-scroll.spec.ts`, the 320 × 568 and 195 × 421 windows now expect `main` to scroll, as the bars stay there, and a 320 × 380 window keeps the one-column case. New: a jsdom test in `phone-bars.test.tsx` that fails on `short:` in the phone column, and `e2e/short-phone.spec.ts`, which measures the bars at 320 × 568 and 320 × 380 in Chromium and WebKit.

## Covers

- shell.phone-bars
- kit.toast
