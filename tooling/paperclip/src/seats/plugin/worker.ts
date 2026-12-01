import { definePlugin, type PluginContext, runWorker } from "@paperclipai/plugin-sdk";
import { runCommand } from "../read/command.ts";
import { readSeat } from "../read/read-seat.ts";
import { unknownSeatRunCount } from "../usage-buckets.ts";
import { runSeatsAccuracy } from "./accuracy-job.ts";
import { databaseAccuracyStore } from "./accuracy-store.ts";
import { registerSeatsBridge } from "./bridge.ts";
import { runSeatsCalibrate } from "./calibrate-job.ts";
import { runSeatsCheck } from "./check-job.ts";
import { runSeatsForecast } from "./forecast-job.ts";
import { databaseForecastStore } from "./forecast-store.ts";
import { runSeatsHistory } from "./history-job.ts";
import { databaseHistoryStore } from "./history-store.ts";
import { databaseTables } from "./paperclip-tables.ts";
import { runSeatsPlan } from "./plan-job.ts";
import { runSeatsRead } from "./read-job.ts";
import { handleSeatsRequest, type SeatsRouteDeps } from "./routes.ts";
import { registerSeatUsageTool } from "./seat-usage-tool.ts";
import { seatsNow } from "./seats-now.ts";
import { SeatsReader } from "./seats-reader.ts";
import { readSeatsSettings } from "./settings.ts";
import { databaseStore, type SeatsStore } from "./store.ts";
import { databaseRecentReadings, databaseStoredReadings } from "./stored-readings.ts";

// The SDK hands route calls no context, so the worker keeps the one `setup` got.
let context: { readonly ctx: PluginContext; readonly reader: SeatsReader } | undefined;

/**
 * The only variables `claude` gets besides the seat's folder: it needs to
 * find itself and a home. Any API key in the worker's environment stays out.
 */
export function commandEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const name of ["PATH", "HOME"]) {
    const value = env[name];
    if (value !== undefined && value !== "") {
      kept[name] = value;
    }
  }
  return kept;
}

/**
 * The `seats` plugin's worker. The host starts it as `worker.js` in the
 * folder `pnpm run build:seats-plugin` writes (`dist/seats/`), after it has
 * run the plugin's migrations. It runs `seats.read` every minute,
 * `seats.history`, `seats.check`, `seats.forecast` and `seats.plan` every 10 minutes,
 * `seats.calibrate` and `seats.accuracy` every night, and answers the
 * board-only route calls, the "AI seats" page and the `seat_usage` tool.
 */
export const plugin = definePlugin({
  async setup(ctx) {
    const store = databaseStore(ctx.db);
    const now = () => new Date();
    const env = commandEnv(process.env);
    const reader = new SeatsReader({
      read: (seat) => readSeat(seat, { run: runCommand, now: () => now().toISOString(), env }),
      store,
      now,
    });
    context = { ctx, reader };
    ctx.jobs.register("seats.read", async () => {
      await runSeatsRead(ctx, reader);
    });
    ctx.jobs.register("seats.history", async () => {
      await runSeatsHistory(ctx, {
        tables: databaseTables(ctx.db),
        store: databaseHistoryStore(ctx.db),
        now,
      });
    });
    ctx.jobs.register("seats.check", async () => {
      await runSeatsCheck(ctx, {
        tables: databaseTables(ctx.db),
        readings: databaseRecentReadings(ctx.db),
        store,
        now,
      });
    });
    ctx.jobs.register("seats.calibrate", async () => {
      await runSeatsCalibrate(ctx, forecastDeps(ctx, store, now));
    });
    ctx.jobs.register("seats.forecast", async () => {
      await runSeatsForecast(ctx, forecastDeps(ctx, store, now));
    });
    ctx.jobs.register("seats.plan", async () => {
      await runSeatsPlan(ctx, { ...forecastDeps(ctx, store, now), tables: databaseTables(ctx.db) });
    });
    ctx.jobs.register("seats.accuracy", async () => {
      await runSeatsAccuracy(ctx, {
        readings: databaseRecentReadings(ctx.db),
        scores: databaseAccuracyStore(ctx.db),
        now,
      });
    });
    registerSeatsBridge(ctx, routeDeps(ctx, reader));
    registerSeatUsageTool(ctx, {
      stored: databaseStoredReadings(ctx.db),
      agents: (companyId) => databaseTables(ctx.db).agentsNow(companyId),
      statuses: (seats) => reader.status(seats),
      now,
    });
  },
  async onApiRequest(input) {
    if (context === undefined) {
      return { status: 503, body: { error: "The AI seats plugin is still starting." } };
    }
    return await handleSeatsRequest(input, routeDeps(context.ctx, context.reader));
  },
});

/** What the forecast jobs read and write: the plugin's own tables. */
function forecastDeps(ctx: PluginContext, store: SeatsStore, now: () => Date) {
  return {
    readings: databaseRecentReadings(ctx.db),
    stored: databaseStoredReadings(ctx.db),
    history: databaseHistoryStore(ctx.db),
    forecast: databaseForecastStore(ctx.db),
    store,
    now,
  };
}

/** What the board-only routes and the page's bridge read, from the database and `seats.read`'s memory. */
function routeDeps(ctx: PluginContext, reader: SeatsReader): SeatsRouteDeps {
  return {
    readSettings: async (companyId) => readSeatsSettings(await ctx.config.get(companyId)),
    store: databaseStore(ctx.db),
    now: () => new Date(),
    reads: (seats) => ({ readerStartedAt: reader.startedAt, seats: reader.status(seats) }),
    seatsNow: (companyId, settings, now) =>
      seatsNow(
        companyId,
        settings,
        {
          tables: databaseTables(ctx.db),
          readings: databaseRecentReadings(ctx.db),
          store: databaseStore(ctx.db),
        },
        now,
      ),
    unknownSeatRuns: async (companyId, since) =>
      unknownSeatRunCount(
        await databaseTables(ctx.db).costRowsSince(companyId, since),
        await databaseHistoryStore(ctx.db).placementsSince(since),
      ),
  };
}

// biome-ignore lint/style/noDefaultExport: the plugin host reads the plugin from the default export.
export default plugin;

runWorker(plugin, import.meta.url);
