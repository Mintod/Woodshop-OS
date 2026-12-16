import { AsyncLocalStorage } from "node:async_hooks";

/** Who is acting, carried through a request so the audit log can record it (DAT-3). */
export type Actor = { userId?: string | null; companyId?: string | null; deviceId?: string | null };

export const actorStore = new AsyncLocalStorage<Actor>();

export function currentActor(): Actor {
  return actorStore.getStore() ?? {};
}

/** Attach an actor to the rest of the current async flow. */
export function enterActor(actor: Actor) {
  actorStore.enterWith(actor);
}

export function runAsActor<T>(actor: Actor, fn: () => Promise<T>): Promise<T> {
  return actorStore.run(actor, fn);
}
