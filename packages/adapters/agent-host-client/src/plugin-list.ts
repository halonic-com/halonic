import { type Schema, s } from "@halonicjs/schema-kit";
import { type AgentHostTransport, readAnswer } from "./transport.ts";

/** One added plugin as the agent host lists it: its id, and whether a person trusts what is in its folder now. */
export interface AgentHostListedPlugin {
  readonly id: string;
  readonly trusted: boolean;
}

const listSchema = s
  .object({
    plugins: s.array(s.object({ id: s.string(), trusted: s.boolean() }).strict()),
  })
  .strict() satisfies Schema<{ readonly plugins: readonly AgentHostListedPlugin[] }>;

/**
 * The plugins added to the agent host's profile, each with whether it is
 * trusted (HAL-13187), for the Library's count line on a phone. No path and
 * no manifest: only the id and the trust.
 *
 * @example
 * const plugins = await new AgentHostPluginList(transport).list();
 * plugins.filter((plugin) => !plugin.trusted).length; // how many aren't trusted yet
 */
export class AgentHostPluginList {
  readonly #transport: AgentHostTransport;

  constructor(transport: AgentHostTransport) {
    this.#transport = transport;
  }

  /**
   * Every added plugin, sorted by id.
   *
   * @throws {@link AgentHostError} when the host can't be reached, serves no list, or answers something else
   */
  async list(): Promise<readonly AgentHostListedPlugin[]> {
    const route = "GET /v1/plugins/list";
    return readAnswer(route, await this.#transport.request(route), listSchema).plugins;
  }
}
