# See how the Inbox and Messenger stay up to date

The Inbox and the Messenger keep a copy of your agents' work from Paperclip.
**Settings › Sync diagnostics** shows how that copy stayed current over the
last 24 hours. Use it when messages seem slow to arrive. It is only in the
desktop app: Studio on a phone or in a browser doesn't have it.

It is read-only. It shows counts and times only: no task title, message,
name, address or key.

## Open it

Open **Settings** and choose **Sync diagnostics**, next to **Connections**. Halonic
reads the numbers when you open it. Press **Read again** for fresh ones. If the
read fails, it says "Sync diagnostics couldn't be read." with **Try again**.

If Halonic started less than 24 hours ago, the numbers cover the time since
then: "Counted since Halonic started, 2 h 12 min ago." They start again from
zero when Halonic restarts.

## What it shows

Connection. Either "Live updates are on", or Halonic checks Paperclip
for changes regularly, because live updates are off or Paperclip doesn't allow
them. Checks run in both cases, just less often with live updates on.

**How changes arrived**, each with its count and share, such as "3 (75%)":

- **Live updates**: Paperclip told Halonic at once.
- **Regular checks**: Halonic asked and found a change.
- **Catch-up after a start**: what Halonic read right after it started, after
  live updates connected or came back, or after Paperclip asked it to read
  again.
- **Your own changes**: what you sent yourself.

**Delays and connection**:

- **Delay of regular checks** and **Delay of live updates**: how long a change
  waited, as a typical time and a time for the slowest 5%, such as "1.2 s
  typical, 4 s for the slowest 5%". "None yet" means nothing has arrived that
  way.
- **Missed by live updates, caught by a check**: changes a check found while
  live updates were on. A high number means live updates aren't reliable.
- **Live updates reconnected**: how many times the connection came back.
- **Time with live updates**, **Time checking only** and **Time live updates
  weren't allowed**.

**Paperclip calls**: for each **Route**, the **Calls**, how many **Failed**, the
**Typical** and **Slowest 5%** times, and the **Data** read (only what Paperclip
sent back). With nothing yet it says "No calls to Paperclip yet."

## Also in the logs

Halonic writes one log line when the connection changes and every 15 minutes.
It is in Halonic's desktop log and is meant for support.
