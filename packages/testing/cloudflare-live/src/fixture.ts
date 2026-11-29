import { createPbkdf2ChainHasher } from "@halonicjs/adapter-password-pbkdf2";
import {
  type CloudflareApi,
  definitionsBucketFor,
  provision,
  resourcesFor,
  type UploadAndSwitchOptions,
  uploadAndSwitch,
  writeWorkspaceSnapshot,
} from "@halonicjs/target-cloudflare-deploy";
import type { CloudflareRest } from "./cloudflare-rest.ts";
import type { runTargetVariables, targetVariables } from "./live-target.ts";
import { teardownFor } from "./teardown.ts";
import { workersDevUrlFor } from "./workers-dev.ts";

/** The routine the fixture deploys: `acme/orders`, signed with the secret `live-hook`; it starts `handle-order`. */
export const fixtureAddress = "acme/orders";

const routineFile = [
  "id: orders",
  "name: Orders",
  "trigger: { webhook: { secret: live-hook } }",
  "run: { workflow: handle-order, input: { order: '{{trigger.body.id}}' } }",
].join("\n");

/** The workflow the routine starts. It ends at its first state, so its run needs no model. */
const workflowFile = [
  "id: handle-order",
  "name: Handle an order",
  "initial: done",
  "states: { done: { type: final } }",
].join("\n");

/** The workflow the run check starts: its one step asks the `writer` agent, whose model is the mock. */
export const fixtureRunWorkflow = { hubId: "acme", workflowId: "reply" } as const;

/** The mock model: it answers the writer from its script, with no network and no key. */
const mockProviderFile = [
  "id: mock",
  "name: Test model",
  "type: mock",
  "local: true",
  "options: { script: { writer: ['Thanks for your order.'] } }",
].join("\n");

const modelsFile = "aliases: { default: { provider: mock, model: echo } }";

const writerFile = ["id: writer", "name: Writer", "model: default"].join("\n");

const replyWorkflowFile = [
  "id: reply",
  "name: Reply",
  "initial: draft",
  "states:",
  "  draft: { agent: writer, input: Reply to the customer, output: reply, on: [{ to: done }] }",
  "  done: { type: final }",
].join("\n");

/** The Durable Object classes of the Worker, as `wrangler.toml` lists them (migration `v1`). */
const durableObjects = [
  { name: "COORDINATION", class_name: "CoordinationObject" },
  { name: "RUN", class_name: "RunObject" },
  { name: "ROUTINES", class_name: "RoutinesObject" },
] as const;

export interface FixtureOptions {
  readonly api: CloudflareApi;
  readonly rest: CloudflareRest;
  readonly accountId: string;
  /** `hlt-<run>-<attempt>`: every name the fixture makes starts with it, so the sweeper can find a leftover. */
  readonly prefix: string;
  /** The Worker, built by `buildWorkerBundle`. */
  readonly bundle: { readonly script: string; readonly hash: string };
  readonly compatibilityDate: string;
  /** Tests inject this; defaults to 32 random bytes as hex. */
  readonly randomSecret?: () => string;
  /** Tests inject this: passed to the upload's self-test. */
  readonly upload?: Pick<UploadAndSwitchOptions, "fetch" | "sleep" | "attempts">;
}

/** A Worker deployed for the live suites. */
export interface DeployedFixture {
  /** The variables `liveWebhookTarget` and `liveRunTarget` read. */
  readonly env: Readonly<
    Record<(typeof targetVariables)[number] | (typeof runTargetVariables)[number], string>
  >;
  /** Deletes everything the fixture made. Safe to call twice. */
  destroy(): Promise<void>;
}

/** The Worker's name for a prefix: the fixture makes it, and the live suites that set an admin key on it find it again. */
export function fixtureWorkerName(prefix: string): string {
  return `${prefix}-w`;
}

/**
 * Throws when the upload ended with warnings, such as a self-test token it couldn't remove. A real
 * deploy only prints them, but the live suites are the one run of that removal on real Cloudflare,
 * so a warning there fails the setup. The warnings name the secret, never its value.
 *
 * @throws Error naming every warning
 */
export function failOnUploadWarnings(done: { readonly warnings?: readonly string[] }): void {
  if (done.warnings === undefined || done.warnings.length === 0) return;
  throw new Error(`The upload ended with warnings: ${done.warnings.join(" ")}`);
}

function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Deploys a Worker with one enabled webhook routine and a mock-model workflow into the live test account: database and
 * buckets, the snapshot with the routine, the upload, workers.dev. If any step fails, what was
 * made so far is deleted and the error is thrown.
 *
 * @throws Error when the prefix doesn't start with `hlt-`, or a Cloudflare call fails
 */
export async function deployWebhookFixture(options: FixtureOptions): Promise<DeployedFixture> {
  const { api, rest, accountId, prefix } = options;
  if (!/^hlt-[a-z0-9][a-z0-9-]*$/.test(prefix)) {
    throw new RangeError(`A live fixture's names start with "hlt-", not "${prefix}".`);
  }
  const random = options.randomSecret ?? newSecret;
  const worker = fixtureWorkerName(prefix);
  const database = resourcesFor(worker)[0]?.name ?? "";
  const blobs = `${worker}-blobs`;
  const definitions = definitionsBucketFor(worker);
  const written: (readonly [string, string])[] = [];
  const destroy = teardownFor({
    api,
    rest,
    accountId,
    worker,
    database,
    buckets: [definitions, blobs],
    written,
  });

  try {
    const subdomain = await rest.workersSubdomain(accountId);
    const host = `${worker}.${subdomain}.workers.dev`;
    await provision(api, { accountId, worker });
    const databaseId = await rest.d1DatabaseId(accountId, database);

    await writeWorkspaceSnapshot(
      {
        async put(key, value) {
          written.push([definitions, key]);
          await rest.putObject(
            accountId,
            definitions,
            key,
            typeof value === "string" ? value : new TextDecoder().decode(value),
          );
        },
      },
      {
        "hubs/acme/workflows/routines/orders.routine.yaml": routineFile,
        "hubs/acme/workflows/handle-order.workflow.yaml": workflowFile,
        "providers/mock.yaml": mockProviderFile,
        "models.yaml": modelsFile,
        "hubs/acme/agents/writer.agent.yaml": writerFile,
        "hubs/acme/workflows/reply.workflow.yaml": replyWorkflowFile,
      },
    );

    const webhookSecret = random();
    // The Worker keeps only the sign-in password's hash; the run check signs in with the password.
    const password = random();
    const uploaded = await uploadAndSwitch(api, {
      accountId,
      worker,
      bundle: options.bundle,
      compatibilityDate: options.compatibilityDate,
      bindings: [
        ...durableObjects.map((binding) => ({ type: "durable_object_namespace", ...binding })),
        { type: "d1", name: "DB", id: databaseId },
        { type: "r2_bucket", name: "BLOBS", bucket_name: blobs },
        { type: "r2_bucket", name: "DEFINITIONS", bucket_name: definitions },
        { type: "plain_text", name: "HALONIC_ALLOWED_HOSTS", text: host },
        { type: "plain_text", name: "HALONIC_DEPLOYMENT_ID", text: prefix },
      ],
      secrets: {
        HALONIC_SECRET_TOKEN_KEY: random(),
        HALONIC_SECRET_SERVE_PASSWORD: await createPbkdf2ChainHasher().hash(password),
        HALONIC_SECRET_LIVE_HOOK: webhookSecret,
      },
      durableObjectMigrations: [
        { tag: "v1", new_sqlite_classes: durableObjects.map((binding) => binding.class_name) },
      ],
      message: "live test fixture",
      ...options.upload,
    });
    failOnUploadWarnings(uploaded);

    const url = await workersDevUrlFor(api, accountId, worker, host, {
      ...(options.upload?.sleep ? { sleep: options.upload.sleep } : {}),
    });
    return {
      env: {
        HALONIC_LIVE_WORKER_URL: url,
        HALONIC_LIVE_WEBHOOK_ADDRESS: fixtureAddress,
        HALONIC_LIVE_WEBHOOK_SECRET: webhookSecret,
        HALONIC_LIVE_PASSWORD: password,
      },
      destroy,
    };
  } catch (error) {
    await destroy().catch((cleanup: unknown) => {
      const reason = cleanup instanceof Error ? cleanup.message : String(cleanup);
      throw new Error(`${error instanceof Error ? error.message : String(error)} (${reason})`, {
        cause: error,
      });
    });
    throw error;
  }
}
