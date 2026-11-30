# studio.src-tauri.crates.screen-still.screen-still

- Status: draft
- Since: unreleased
- Source: HAL-18778, HAL-18817, HAL-18563 (board request on HAL-10, 25 Nov); sketch on HAL-18562

When the shell asks for a still of one screen, the crate shall read that screen's pixels once, into memory only, and hand them back as opaque RGBA rows, top row first, without writing a file. On Windows it shall read them with GDI, on Linux over X11, and on macOS 14 and later with ScreenCaptureKit's `SCScreenshotManager`, from the display that holds the area's top-left corner. When the area reaches onto another display, it shall read only the part on that display and hand back a still of the whole area's size, the rest opaque black. On macOS before 14, on Linux under Wayland, or on a screen whose pixels aren't 32 bits, it shall refuse as unavailable rather than return a wrong picture. While the person hasn't allowed Screen Recording for the app, it shall refuse to take a still as not permitted, without asking: taking a still shall never show the system's prompt. Only when the shell asks for the permission shall it ask macOS, and only then may macOS show its prompt. On Windows and Linux, the permission shall always count as allowed. When ScreenCaptureKit doesn't answer within 5 seconds, it shall fail rather than wait, and a late answer shall be dropped and released. When asked to crop a still, it shall return only the pixels inside the box, and nothing for an empty box or one that reaches outside the still.

## Examples

- Given a 3 × 2 still,
  when the shell crops the box at (1, 1) of 2 × 1,
  then it gets the two pixels of the second row's last two columns.
- Given the same still,
  when the shell crops a box of 2 × 1 at (2, 0),
  then it gets no crop.
- Given rows of BGRA pixels with padding at the end of each row,
  when they become a still,
  then each pixel's red and blue swap, the padding is dropped and every pixel is opaque.
- Given macOS where Screen Recording isn't allowed,
  when the shell asks for a still,
  then it is refused as not permitted and macOS shows no prompt.
- Given a Retina display of 1440 × 900 points and 2880 pixels wide,
  when the shell asks for the area at (200, 100) of 800 × 600 device pixels,
  then the still is the box at (100, 50) of 400 × 300 points on that display, 800 × 600 pixels.
- Given Windows or Linux,
  when the shell asks whether it may read the screen,
  then it may.
- Given a window at scale 2 whose right half reaches past the Retina display's edge onto another display,
  when the shell asks for its area,
  then the still has the window's size, with the Retina display's part on the left and the rest black.
