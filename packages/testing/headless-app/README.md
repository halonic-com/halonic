# @halonicjs/testing-headless-app

Boots one or more features on `@halonicjs/app` with no shell, React or DOM, so a test proves a
feature runs without screens. A dev dependency only: no package lists it under `dependencies`.

- **Layer:** testing
- **Owner:** owen
- **Public API:** `@halonicjs/testing-headless-app`

`HeadlessApp.boot` runs each feature's `register` against a recording Studio: `services` is real,
and every other point (places, commands, settings, …) is kept as data in `contributions` and never
loaded, so screens are never imported. Services the app provides in the Studio
(`studio-services`) come from in-memory fakes. A test drives the features through
`app.commands` / `app.send` and reads `app.emitted()`.

`modulesLoadedBy(entry)` runs a script in a fresh Node and lists every module it loads;
`rendererModules` picks out React and React DOM from that list. A feature's `feature.ts` imports
`defineFeature` from `@halonicjs/studio-shell/feature`, the shell's React-free entry point.

## Example

```ts
const app = HeadlessApp.boot<OverviewCommands, OverviewEvents>({
  features: [overviewFeature],
  fakes: [fakeService(OverviewMessagingService, new FakeAgentMessaging())],
});
const overview = app.service(OverviewService);
overview.subscribe(() => app.events.emit("overview.changed", overview.snapshot()));
app.commands.register("overview.start", () => overview.start());
await app.send("overview.start");
app.emitted(); // [{ name: "overview.changed", payload: { kind: "ready", … } }]
```

`src/overview-scenario.ts` is the full example; its test also checks that no `react` or
`react-dom` module loads.
