# See how the Inbox and Messenger stay up to date

The Inbox and the Messenger keep a copy of your agents' work from Paperclip.
**Settings › Sync diagnostics** shows how that copy stayed current over the
last 24 hours. Use it when messages seem slow to arrive.

It is read-only. It shows counts and times only: no task title, message,
name, address or key.

## Open it

Open **Settings** and choose **Sync diagnostics**, next to Connections. Halonic
reads the numbers when you open it. Press **Read again** for fresh ones. If the
read fails, it says "Sync diagnostics couldn't be read." with **Try again**.

If Halonic started less than 24 hours ago, the numbers cover the time since
then: "Counted since Halonic started, 2 h 12 min ago." They start again from
zero when Halonic restarts.

## What it shows

**The connection.** Either "Live updates are on", or Halonic checks Paperclip
for changes regularly, because live updates are off or Paperclip doesn't allow
them. For now, Halonic always checks regularly.

**How changes arrived**, each with its count and share, such as "3 (75%)":

- **Live updates**: Paperclip told Halonic at once.
- **Regular checks**: Halonic asked and found a change.
- **Catch-up after a start**: Halonic read everything when it started.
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

**Paperclip calls**: for each route, the calls, how many **Failed**, the
**Typical** and **Slowest 5%** times, and the **Data** moved. With nothing yet
it says "No calls to Paperclip yet."

## Also in the logs

Halonic writes one log line when the connection changes and every 15 minutes.
