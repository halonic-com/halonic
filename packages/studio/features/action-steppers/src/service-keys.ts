// This package's service keys, apart from `api.ts` so a feature's `feature.ts` reaches them
// without the screens `api.ts` also exports. It is the `./service-keys` entry point and must stay
// React-free: a feature that wants these services boots headless (HAL-21562).

import type { RequesterPolicy, StepperCatalog } from "@halonicjs/action-steppers";
import { type ServiceKey, serviceKey } from "@halonicjs/app";

/**
 * The installed catalog of reviewed definitions, step types and browser pages. The app provides it
 * once `core/action-catalog` ships (HAL-17518); without it every request is unreadable, since
 * nothing is in the catalog.
 */
export const ActionCatalogService: ServiceKey<StepperCatalog> =
  serviceKey<StepperCatalog>("action-steppers.catalog");

/**
 * The user's requester policy, from their profile (HAL-17491 6.5). The app provides it once
 * Settings can change it; without it the default holds: anyone may ask for routine steppers and
 * nobody for more.
 */
export const RequesterPolicyService: ServiceKey<RequesterPolicy> = serviceKey<RequesterPolicy>(
  "action-steppers.requester-policy",
);
