# deploy.selftest-token-removed

- Status: active
- Since: unreleased
- Source: HAL-17804, HAL-21576

When the new version passed its self-test and serves all traffic, the deploy shall remove the self-test token secret from the Worker, so its `/self-test` route stays closed for the rest of the version's life. For a live upload it reads the new version's id first, since removing a secret makes Cloudflare deploy a secret-change version. When the removal still fails after 3 tries, half a second apart, the deploy shall still end as deployed and write its deploy record, with a warning saying the new version passed and serves traffic, that its `/self-test` route stays open, and which secret to remove. A version that failed its self-test keeps its token: it serves no traffic, or the failure already says it is live.

Rationale: the token is needed only while the deploy tests the version; kept for the version's life it leaves a route open that nobody uses.

## Examples

- Given a passing self-test, then after the switch the deploy removes `HALONIC_SELFTEST_TOKEN`.
- Given a failing self-test, then the token is not removed.
- Given a removal that keeps failing, then it is tried 3 times and the deploy ends as deployed, its record written, with a warning naming the secret, never its value.
