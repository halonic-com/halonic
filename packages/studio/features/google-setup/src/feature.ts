import { InboxService, InboxViewStateService } from "@halonicjs/studio-feature-inbox/api";
import { RunsListService } from "@halonicjs/studio-feature-runs/api";
import { defineFeature } from "@halonicjs/studio-shell";
import { GoogleSetupAccountsService, GoogleSetupSourceService } from "./api.ts";
import { googleSetupSource } from "./google-setup-source.ts";

/**
 * The Google setup feature. When a workspace opens, it adds the Google setup source to that
 * workspace's Inbox, built from the accounts the app provides, shows a header badge for each
 * account that needs a sign-in again or a new secret and for each Google API a run found switched off, and adds the Google block to the page of
 * the connector each account belongs to.
 */
export const googleSetupFeature = defineFeature({
  id: "google-setup",
  title: "Google setup",
  // The badges and the connector block open an account's setup item through the Inbox's page state.
  needs: [GoogleSetupAccountsService, InboxService, InboxViewStateService, RunsListService],
  provides: [GoogleSetupSourceService],
  register(studio) {
    studio.services.provide(GoogleSetupSourceService, (services) => {
      const source = googleSetupSource(services.get(GoogleSetupAccountsService));
      services.get(InboxService).addSetupSource(source);
      return source;
    });
    studio.dialogs.add({
      id: "google-setup.connector-badges",
      order: 20,
      view: "ConnectorBadges",
      load: () => import("./ui/connector-badges.tsx"),
    });
    studio.itemPage.addSection({
      on: "connector",
      id: "google-setup.connector",
      title: "Google",
      order: 20,
      view: "ConnectorSection",
      load: () => import("./ui/connector-section.tsx"),
    });
  },
});

/**
 * The Google setup feature of a served window (`google-setup.served`). It adds only the Inbox's
 * setup source: the badges and the connector block need the Library's connector page, which a
 * served window doesn't have. Register it in place of {@link googleSetupFeature}, never with it.
 */
export const servedGoogleSetupFeature = defineFeature({
  id: "google-setup",
  title: "Google setup",
  needs: [GoogleSetupAccountsService, InboxService],
  provides: [GoogleSetupSourceService],
  register(studio) {
    studio.services.provide(GoogleSetupSourceService, (services) => {
      const source = googleSetupSource(services.get(GoogleSetupAccountsService));
      services.get(InboxService).addSetupSource(source);
      return source;
    });
  },
});
