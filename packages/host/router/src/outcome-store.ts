import type { RouteOutcomeRow } from "./run-outcome.ts";

/** A value SQLite takes or gives. */
type SqlValue = string | number | bigint | null;

/** A prepared statement, as {@link SqliteDatabase.prepare} gives it. */
export interface SqliteStatement {
  run(...values: SqlValue[]): { readonly changes: number | bigint };
  all(): Record<string, unknown>[];
}

/**
 * The part of a SQLite database the store uses. Node's `DatabaseSync`
 * (`node:sqlite`) has this shape: the router service on Halonic Server opens
 * its database file and passes it in, so this package uses no Node API.
 */
export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

/**
 * The SQL type of each `route_outcomes` column the cost export fills
 * (architecture note section 6), by the row field it holds. The column's name
 * is the field's in snake_case. The outcome columns that arrive later (CI,
 * reviews, merge, reward) are added by the tasks that fill them.
 */
const columnTypes: Readonly<Record<keyof RouteOutcomeRow, "TEXT" | "INTEGER" | "REAL">> = {
  decisionId: "TEXT",
  runId: "TEXT",
  taskId: "TEXT",
  stepIndex: "INTEGER",
  step: "TEXT",
  variantId: "TEXT",
  alias: "TEXT",
  provider: "TEXT",
  pinnedHost: "TEXT",
  tokensIn: "INTEGER",
  tokensOut: "INTEGER",
  cacheReadTokens: "INTEGER",
  cacheWriteTokens: "INTEGER",
  costUsd: "REAL",
  paidCostUsd: "REAL",
  reportedCostUsd: "REAL",
  priceVersion: "TEXT",
  costDrift: "INTEGER",
  exitCause: "TEXT",
  trainingEvidence: "INTEGER",
  agentMinutes: "REAL",
};

/** The fields SQLite keeps as 0 or 1. */
const booleanFields = new Set<keyof RouteOutcomeRow>(["costDrift", "trainingEvidence"]);

const fields = Object.keys(columnTypes) as (keyof RouteOutcomeRow)[];

function columnOf(field: keyof RouteOutcomeRow): string {
  return field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * `run_id` is unique: it is the export's cursor. A run Paperclip lists again
 * on a later read, or twice in one, is never counted twice.
 */
const createTable = `CREATE TABLE IF NOT EXISTS route_outcomes (${fields
  .map((field) => `${columnOf(field)} ${columnTypes[field]}${field === "runId" ? " UNIQUE" : ""}`)
  .join(", ")})`;

const insertRow = `INSERT INTO route_outcomes (${fields.map(columnOf).join(", ")}) VALUES (${fields
  .map(() => "?")
  .join(", ")}) ON CONFLICT (run_id) DO NOTHING`;

const selectRows = `SELECT ${fields.map(columnOf).join(", ")} FROM route_outcomes ORDER BY rowid`;

/**
 * The router's `route_outcomes` table in its SQLite database on Halonic
 * Server. It holds no secrets and no task text: IDs, tokens, costs and how
 * each run ended.
 *
 * @example
 * const store = new RouteOutcomeStore(new DatabaseSync("router.sqlite"));
 * store.add(row); // false when the run already has its row
 */
export class RouteOutcomeStore {
  readonly #database: SqliteDatabase;
  readonly #insert: SqliteStatement;

  /** Uses `database`, creating the table when it isn't there yet. */
  constructor(database: SqliteDatabase) {
    database.exec(createTable);
    this.#database = database;
    this.#insert = database.prepare(insertRow);
  }

  /** Writes `row`; `false` when its run already has a row, which is kept as it is. */
  add(row: RouteOutcomeRow): boolean {
    const values = fields.map((field): SqlValue => {
      const value = row[field];
      return typeof value === "boolean" ? Number(value) : value;
    });
    return Number(this.#insert.run(...values).changes) === 1;
  }

  /** Every row, in the order they were written. */
  rows(): RouteOutcomeRow[] {
    return this.#database
      .prepare(selectRows)
      .all()
      .map((stored) => {
        const entries = fields.map((field) => {
          const value = stored[columnOf(field)];
          return [field, booleanFields.has(field) ? value === 1 : value];
        });
        return Object.fromEntries(entries) as RouteOutcomeRow;
      });
  }
}
