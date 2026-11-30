import { paramNamePattern, type Route, viewPattern } from "./boundary-schema.ts";
import type { RouteProblem } from "./route.ts";

/** A view a feature registers: its name and the parameters its routes may carry. */
export interface RouteView {
  /** Such as `inbox` or `runs/step`. */
  readonly view: string;
  /** The parameter names a route to this view may carry, such as `["item"]`. */
  readonly params: readonly string[];
}

/** Thrown for a second registration of the same view, or a view or parameter name that isn't one. */
export class RouteTableError extends Error {
  override name = "RouteTableError";
}

/**
 * The views a window can show, as features register them in their
 * `feature.ts`. Navigation checks each route against it, so a route never
 * names a view nobody draws. One table per window or app; nothing global.
 *
 * @example
 * const routes = new RouteTable();
 * const remove = routes.add({ view: "inbox", params: ["item"] });
 * routes.problemWith({ view: "inbox", params: { item: "a" } }); // undefined
 */
export class RouteTable {
  private readonly views = new Map<string, RouteView>();

  /**
   * Registers a view.
   *
   * @returns a function that removes this view again; it leaves a later registration alone
   * @throws RouteTableError when the view is already registered, or a name isn't one
   */
  add(view: RouteView): () => void {
    if (!viewPattern.test(view.view)) {
      throw new RouteTableError(`"${view.view}" is not a view name.`);
    }
    const badParam = view.params.find((name) => !paramNamePattern.test(name));
    if (badParam !== undefined) {
      throw new RouteTableError(
        `"${badParam}" of the view "${view.view}" is not a parameter name.`,
      );
    }
    if (this.views.has(view.view)) {
      throw new RouteTableError(`The view "${view.view}" is already registered.`);
    }
    // A copy, so a feature changing its array later can't change the table.
    const entry: RouteView = { view: view.view, params: [...view.params] };
    this.views.set(view.view, entry);
    return () => {
      if (this.views.get(view.view) === entry) {
        this.views.delete(view.view);
      }
    };
  }

  /** Whether a view is registered. */
  has(view: string): boolean {
    return this.views.has(view);
  }

  /**
   * Why a route can't be shown, or `undefined` when it can: its view isn't
   * registered, or it carries a parameter its view doesn't list.
   */
  problemWith(route: Route): RouteProblem | undefined {
    const view = this.views.get(route.view);
    if (view === undefined) {
      return { kind: "unknown-view", message: `No view "${route.view}" is registered.` };
    }
    const unknown = Object.keys(route.params).find((name) => !view.params.includes(name));
    if (unknown !== undefined) {
      return {
        kind: "unknown-param",
        message: `The view "${route.view}" has no parameter "${unknown}".`,
      };
    }
    return undefined;
  }
}
