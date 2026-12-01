// The public API of @halonicjs/testing-headless-app. A dev dependency only: no package lists
// it under `dependencies`.
export {
  type EmittedEvent,
  fakeService,
  HeadlessApp,
  HeadlessAppError,
  type HeadlessAppOptions,
  type ServiceFake,
} from "./headless-app.ts";
export { modulesLoadedBy, rendererModules } from "./loaded-modules.ts";
export { NotPlainDataError, requirePlainData } from "./plain-data.ts";
export type { Contribution } from "./recording-studio.ts";
export type { UiOnlyMembers } from "./ui-state.ts";
