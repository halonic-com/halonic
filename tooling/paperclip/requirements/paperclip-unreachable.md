# paperclip.paperclip-unreachable

- Status: active
- Since: unreleased
- Source: HAL-18132 item 6; Chief on HAL-17912 (25 Nov 08:11 and 08:13 UTC), after HAL-17916: board sessions and watchers lost Paperclip's API from 08:04 to 08:12 UTC without any alert

The plugin shall count a Paperclip call as unreachable only when it never got Paperclip's answer (an in-process call that timed out or found the host not running, or a Paperclip API request that failed on the network, got a 502, 503 or 504, or got a 403 with an empty body), and never when Paperclip answered, such as a refused scope or a task that can't be woken.

The plugin shall build an unreachable call's reason only from the failure's code or error name and the call's name, never from an error message, so no key or URL a message quotes reaches a log line or a comment.

If a Paperclip call in a merge control or PR watcher pass is unreachable, then the pass shall fail every later Paperclip call at once except the save of its own state, which records only what the pass already did, decide nothing more, and end with `paperclip-unreachable` and the reason in its log line instead of an error.

If the unreachable call got an empty 403, then the pass's log line and the recovery comment shall give the reason as "empty 403: likely a Cloudflare Access audience mismatch (path under the wrong Access app)".

When every job that had an unreachable pass for a company in a gap has since had a pass that reaches Paperclip, the plugin shall post one comment on the reader alert task (HAL-16007) naming the start and the end of the gap in Amsterdam time and the number of skipped passes per job.

If the plugin's worker restarts before a gap has ended, then the plugin shall post no recovery comment for that gap, and the restart-safe start-up (HAL-18132 item 7) shall report the restart instead.

The plugin shall add no Cloudflare Access header and no service token to any Paperclip client.

## Examples

- Given Paperclip is unreachable for two merge control passes,
  when the third pass reaches it,
  then the first two log `paperclip-unreachable` and decide nothing, and exactly one comment names 2 skipped passes.
- Given a Paperclip API read gets a 403 with an empty body,
  when the pass ends,
  then its log line says "empty 403: likely a Cloudflare Access audience mismatch".
- Given a pass's call is refused because the task can't be woken,
  when the pass ends,
  then it is not counted as unreachable.
- Given the PR watcher is unreachable on one pass and merge control reaches Paperclip after it,
  when the PR watcher reaches Paperclip again,
  then only that pass posts the comment, naming the PR watcher's skipped passes.
- Given a pass's state save comes after an unreachable call that a step caught,
  when the pass ends,
  then the state save still goes out.
- Given the recovery comment fails to post,
  when the next pass reaches Paperclip,
  then that pass posts it.
- Given a Paperclip API fetch fails before it is sent because its key holds a line break,
  when the pass ends,
  then the failure is not counted as unreachable, and no log line or comment quotes the key.
