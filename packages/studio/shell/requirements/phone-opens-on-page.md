# shell.phone-opens-on-page

- Status: active
- Since: unreleased
- Source: HAL-22374 (gap G2 of the first-run flow check on HAL-22363); first-run-flow 10.2 R10 (HAL-7985); `shell.studio-phone`

When the Studio window first draws in the phone layout and the workspace opened on a page other than Home, such as Support reply's page after **Open demo**, the shell shall show that page where it lives on the phone, with the focus on its title, as narrowing the window does (`shell.studio-phone`), so **Back** leads to the place that lists it. A workspace that opened on Home shall show Home.

## Examples

- Given a window at the phone width and **Open demo**, which opens the demo on Support reply,
  when the window first draws,
  then it shows Support reply's page with the focus on its title, and **Back** leads to Workflows.
- Given a window at the phone width and a workspace that opened on Home,
  when the window first draws,
  then it shows Home, with no **Back**.
