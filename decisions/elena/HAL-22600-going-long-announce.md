# Decision: the first-run bar says when Something wrong? appears during a long run

- Approval: https://paperclip.halonic.com/HAL/issues/HAL-22600 (the accessibility finding from the post-merge check on HAL-22597 asks for the line and the example)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:SEdhh7gul37Jt3a2F5EB3bHFEMX7RK3KMNtanQNZpeA68fn472bpHzyRq/NucFV8ZRqD0UxAQQHKcDtuQDMQDA==

10 seconds into the first run, **Something wrong?** joins the first-run bar without moving the focus, so a
screen reader user waiting on the run page never learned it was there. The requirement gains one sentence:
the bar says once, politely through the window's announcer, "The run is taking a while. Something wrong?
is in the first-run bar.", leaves the focus where it is, and says nothing where the button is there from
the start (after a failed run, at Approve). A later draw doesn't repeat it; when the count starts over (the
run goes on after Approve, or a window is drawn again mid-run), it is said again once the new count reaches
10 seconds. One example is added. Nothing else in the requirement changes,
and no test was weakened.

## Covers

- first-run.bar
