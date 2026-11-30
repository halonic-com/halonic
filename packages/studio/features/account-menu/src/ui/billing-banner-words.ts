/**
 * The billing banners' words, as drawn on board 10 (HAL-13521, round 5): flow C6 for a failed
 * payment, C2's `trial.ending` and C3's "no plan". The trial's "Then it's {price} a month." is left
 * out: the account menu's facts carry no price, and the banner never makes one up.
 */
export const billingBannerWords = {
  /** "Your payment for Pro didn't go through"; "your plan" when the facts name none. */
  paymentFailedTitle: (plan: string | null) =>
    `Your payment for ${plan ?? "your plan"} didn't go through`,
  paymentFailedLine: (date: string) =>
    `Update your card by ${date} to keep your full plan. Until then you have less usage.`,
  updateCard: "Update card",
  trialEndsTitle: (date: string) => `Your trial ends on ${date}`,
  managePlan: "Manage plan",
  noPlanTitle: "You don't have a plan right now",
  noPlanLine: (date: string) =>
    `Choose a plan to start runs. Your runs and files stay until ${date}.`,
  choosePlan: "Choose a plan",
  exportData: "Export my data",
  close: "Close",
} as const;
