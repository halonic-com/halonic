import {
  CommandBus,
  type CommandInput,
  type CommandMap,
  EventBus,
  type EventMap,
  type ServiceKey,
  ServiceRegistry,
} from "@halonicjs/app";
import type { Feature, ServiceFactory, ServiceLookup } from "@halonicjs/studio-shell";
import { requirePlainData } from "./plain-data.ts";
import { type Contribution, recordingStudio } from "./recording-studio.ts";

/** An in-memory stand-in for a service the app (`studio-services`) provides in the Studio. */
export interface ServiceFake<Service> {
  readonly key: ServiceKey<Service>;
  readonly service: Service;
}

/** Pairs a key with its fake, keeping the two types in step. */
export function fakeService<Service>(
  key: ServiceKey<Service>,
  service: Service,
): ServiceFake<Service> {
  return { key, service };
}

/** What {@link HeadlessApp.boot} starts. */
export interface HeadlessAppOptions {
  /** The features, in the order they register, as their `feature.ts` exports them. */
  readonly features: readonly Feature[];
  /** Fakes for the services the features need or want that no feature provides. */
  readonly fakes?: readonly ServiceFake<unknown>[];
}

/** One event the app emitted, in the order it was emitted. */
export interface EmittedEvent {
  readonly name: string;
  readonly payload: unknown;
}

/** Thrown when the features don't fit together, such as a needed service nobody provides. */
export class HeadlessAppError extends Error {
  override name = "HeadlessAppError";
}

interface Provided {
  readonly feature: Feature;
  readonly key: ServiceKey<unknown>;
  readonly factory: ServiceFactory<unknown>;
}

/**
 * Features booted on `@halonicjs/app` with no shell, React or DOM: their `register` runs
 * against a recording Studio, their services are built into a `ServiceRegistry`, and a test
 * drives them through a `CommandBus` and reads what they emit on an `EventBus`.
 */
export class HeadlessApp<
  Commands extends CommandMap<Commands> = Record<string, never>,
  Events extends EventMap<Events> = Record<string, never>,
> {
  /** Commands a test (or the features' bridge to the app) registers and sends. */
  readonly commands = new CommandBus<Commands>();
  /** Events; each one emitted is also kept in {@link emitted}, and must be plain data. */
  readonly events = new EventBus<Events>();
  /** What the features added to Studio points, as data. */
  readonly contributions: readonly Contribution[];

  private readonly registry: ServiceRegistry;
  private readonly seen: EmittedEvent[] = [];

  private constructor(registry: ServiceRegistry, contributions: readonly Contribution[]) {
    this.registry = registry;
    this.contributions = contributions;
    const emit = this.events.emit.bind(this.events);
    this.events.emit = (name, payload) => {
      requirePlainData(payload, `The payload of the event "${String(name)}"`);
      this.seen.push({ name: String(name), payload });
      emit(name, payload);
    };
  }

  /**
   * Registers the features and builds their services.
   *
   * @throws HeadlessAppError when a feature needs a service that no fake and no earlier
   *   feature provides, provides a service it doesn't list, or leaves one out
   */
  static boot<
    Commands extends CommandMap<Commands> = Record<string, never>,
    Events extends EventMap<Events> = Record<string, never>,
  >(options: HeadlessAppOptions): HeadlessApp<Commands, Events> {
    const registry = new ServiceRegistry();
    for (const fake of options.fakes ?? []) {
      registry.provide(fake.key, fake.service);
    }
    const contributions: Contribution[] = [];
    const provided: Provided[] = [];
    for (const feature of options.features) {
      registerFeature(feature, registry, provided, contributions);
    }
    buildServices(registry, provided);
    return new HeadlessApp<Commands, Events>(registry, contributions);
  }

  /** A service a feature provided, or a fake. */
  service<Service>(key: ServiceKey<Service>): Service {
    return this.registry.get(key);
  }

  /**
   * Runs a command and returns what its handler returns.
   *
   * @throws NotPlainDataError (as a rejection) when the result isn't plain data
   */
  async send<Name extends keyof Commands>(
    name: Name,
    ...input: CommandInput<Commands[Name]>
  ): Promise<Commands[Name]["output"]> {
    const result = await this.commands.execute(name, ...input);
    requirePlainData(result, `The result of the command "${String(name)}"`);
    return result;
  }

  /** Every event emitted so far, oldest first. */
  emitted(): readonly EmittedEvent[] {
    return [...this.seen];
  }

  /** Disposes the services, newest first. */
  close(): Promise<void> {
    this.commands.close();
    this.events.clear();
    return this.registry.dispose();
  }
}

function registerFeature(
  feature: Feature,
  registry: ServiceRegistry,
  provided: Provided[],
  contributions: Contribution[],
): void {
  for (const key of feature.needs) {
    const available = registry.has(key) || provided.some((entry) => entry.key.name === key.name);
    if (!available) {
      throw new HeadlessAppError(
        `The feature "${feature.id}" needs "${key.name}", but no fake and no earlier feature provides it. Pass a fake.`,
      );
    }
  }
  let open = true;
  const services = {
    provide: <Service>(key: ServiceKey<Service>, factory: ServiceFactory<Service>): void => {
      if (!open || !feature.provides.some((listed) => listed.name === key.name)) {
        throw new HeadlessAppError(
          `The feature "${feature.id}" provided "${key.name}" outside register or without listing it in provides.`,
        );
      }
      provided.push({ feature, key, factory: factory as ServiceFactory<unknown> });
    },
  };
  feature.register(recordingStudio(feature.id, services, (entry) => contributions.push(entry)));
  open = false;
  for (const key of feature.provides) {
    if (!provided.some((entry) => entry.feature === feature && entry.key.name === key.name)) {
      throw new HeadlessAppError(
        `The feature "${feature.id}" lists "${key.name}" in provides but never provides it.`,
      );
    }
  }
}

/** Builds each provided service once, building a service it reads first. */
function buildServices(registry: ServiceRegistry, provided: readonly Provided[]): void {
  const building = new Set<Provided>();
  const build = (entry: Provided): void => {
    if (registry.has(entry.key)) return;
    if (building.has(entry)) {
      throw new HeadlessAppError(`The service "${entry.key.name}" needs itself through others.`);
    }
    building.add(entry);
    registry.provide(entry.key, entry.factory(lookupFor(entry.feature, registry, provided, build)));
    building.delete(entry);
  };
  for (const entry of provided) {
    build(entry);
  }
}

function lookupFor(
  feature: Feature,
  registry: ServiceRegistry,
  provided: readonly Provided[],
  build: (entry: Provided) => void,
): ServiceLookup {
  const find = <Service>(key: ServiceKey<Service>): Service | undefined => {
    const listed = [feature.needs, feature.wants, feature.provides].some((keys) =>
      keys.some((listedKey) => listedKey.name === key.name),
    );
    if (!listed) {
      throw new HeadlessAppError(
        `The feature "${feature.id}" asked for "${key.name}" but doesn't list it in needs or wants.`,
      );
    }
    const entry = provided.find((candidate) => candidate.key.name === key.name);
    if (entry !== undefined) build(entry);
    return registry.has(key) ? registry.get(key) : undefined;
  };
  return {
    find,
    get: <Service>(key: ServiceKey<Service>): Service => {
      const service = find(key);
      if (service === undefined) {
        throw new HeadlessAppError(
          `The feature "${feature.id}" asked for "${key.name}", but no fake and no feature provides it.`,
        );
      }
      return service;
    },
  };
}
