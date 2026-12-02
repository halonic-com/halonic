/** The reader token's binding in tests' settings. */
export const readerTokenRef = { type: "secret_ref", secretId: "secret-reader" } as const;

/**
 * The settings merge control requires at every pass (HAL-18132 item 4),
 * under the test's own: the reader token and the queue login.
 */
export function withRequiredSettings(config: Record<string, unknown>): Record<string, unknown> {
  const section = (config["mergeControl"] ?? {}) as Record<string, unknown>;
  return {
    githubToken: readerTokenRef,
    ...config,
    mergeControl: { mergerLogin: "acme-queue", ...section },
  };
}
