import {
  effectiveSnoozed,
  type ThreadSnoozeShell,
} from "@t3tools/client-runtime/state/thread-settled";

export type ThreadNotificationKind = "input" | "completion";

export interface ThreadNotificationObservation {
  /** Status and request key, or status and run without a request, while the thread needs attention. */
  readonly attention: string | null;
  /** The pending request's id, when it has one; null whenever attention is. */
  readonly requestId: string | null;
  /** The thread is idle and its latest run completed. */
  readonly settled: boolean;
  /** When the latest run completed, if it did. */
  readonly completedAt: number | null;
  /** The latest run answers a background-work progress wake, like a Monitor line. */
  readonly backgroundWake: boolean;
}

/** Matches the push relay's completion confirmation: a final wake can start right after a progress wake. */
export const RELEASED_COMPLETION_GRACE_MS = 5_000;

/**
 * Whether completion notifications are suppressed by snooze. A completion that landed
 * during the snooze stays suppressed even when its update is processed after the wake.
 */
export function isSnoozedForNotification(
  thread: ThreadSnoozeShell,
  completedAt: number | null,
  now: number,
): boolean {
  if (effectiveSnoozed(thread, { now: new Date(now).toISOString() })) return true;
  if (completedAt === null) return false;
  if (thread.snoozedAt != null && completedAt < Date.parse(thread.snoozedAt)) return false;
  return effectiveSnoozed(thread, { now: new Date(completedAt).toISOString() });
}

export function createThreadNotificationGate<Key>(
  notify: (key: Key, kind: ThreadNotificationKind) => void,
) {
  // The newest completion already notified, or deliberately skipped.
  const handled = new Map<Key, number>();
  // Wake completions waiting out the grace, by completion time; no timer while paused.
  const releases = new Map<
    Key,
    { readonly at: number; readonly timer: ReturnType<typeof setTimeout> | undefined }
  >();
  const release = (key: Key, at: number) => {
    const timer = setTimeout(() => {
      releases.delete(key);
      handled.set(key, at);
      notify(key, "completion");
    }, RELEASED_COMPLETION_GRACE_MS);
    releases.set(key, { at, timer });
  };
  const skip = (key: Key, at: number | null) => {
    if (at !== null && at > (handled.get(key) ?? -Infinity)) handled.set(key, at);
  };
  const cancel = (key: Key) => {
    clearTimeout(releases.get(key)?.timer);
    releases.delete(key);
  };
  // A request seen while foreign is still fresh for a live ownership handoff.
  const attended = new Map<Key, Map<string, boolean>>();
  const lastUnkeyedNotification = new Map<Key, string>();
  const suppressCompletion = (key: Key, at: number | null) => {
    skip(key, releases.get(key)?.at ?? null);
    skip(key, at);
    cancel(key);
  };
  const attend = (
    key: Key,
    prior: ThreadNotificationObservation | undefined,
    next: ThreadNotificationObservation,
    canNotify: boolean,
    requestHandedOff: boolean,
  ): boolean => {
    const attention = next.attention;
    if (attention === null) {
      attended.delete(key);
      lastUnkeyedNotification.delete(key);
      return false;
    }
    if (next.requestId === null) {
      const shouldNotify =
        canNotify &&
        (attention !== prior?.attention ||
          (requestHandedOff && lastUnkeyedNotification.get(key) !== attention));
      if (shouldNotify) lastUnkeyedNotification.set(key, attention);
      return shouldNotify;
    }
    let seen = attended.get(key);
    if (seen === undefined) {
      seen = new Map();
      attended.set(key, seen);
    }
    const notified = seen.get(attention);
    const shouldNotify = canNotify && (notified === undefined || (requestHandedOff && !notified));
    seen.set(attention, notified === true || shouldNotify);
    return shouldNotify;
  };
  return {
    suppressCompletion,
    observe(
      key: Key,
      prior: ThreadNotificationObservation | undefined,
      next: ThreadNotificationObservation,
      options: {
        readonly archived: boolean;
        readonly quiet: boolean;
        readonly snoozed: boolean;
        readonly foreign?: boolean;
        readonly requestHandedOff?: boolean;
      },
    ): void {
      // The grace survives updates that keep the wake's completion; anything else cancels it.
      const pending = releases.get(key);
      const silenced = options.archived || options.quiet || options.snoozed || options.foreign;
      if (pending?.at === next.completedAt && !silenced) {
        if (pending.timer === undefined) release(key, pending.at);
        return;
      }
      if (options.foreign) {
        suppressCompletion(key, next.completedAt);
      } else {
        cancel(key);
        if (!prior || silenced) skip(key, next.completedAt);
      }
      const canNotify = prior !== undefined && !options.archived && !options.foreign;
      const notifyAttention = attend(
        key,
        prior,
        next,
        canNotify,
        options.requestHandedOff ?? false,
      );
      if (!canNotify) return;
      if (notifyAttention) {
        notify(key, "input");
        return;
      }
      const at = next.completedAt;
      if (!next.settled || at === null || at <= (handled.get(key) ?? -Infinity)) return;
      if (next.backgroundWake) {
        release(key, at);
        return;
      }
      handled.set(key, at);
      notify(key, "completion");
    },
    /** Stops grace timers while the snapshot is stale; the next observation restarts or drops them. */
    pause(): void {
      for (const [key, { at, timer }] of releases) {
        clearTimeout(timer);
        releases.set(key, { at, timer: undefined });
      }
    },
    /** Forgets threads that left the snapshot. */
    retain(keys: ReadonlySet<Key>): void {
      for (const key of handled.keys()) if (!keys.has(key)) handled.delete(key);
      for (const key of releases.keys()) if (!keys.has(key)) cancel(key);
      for (const key of attended.keys()) if (!keys.has(key)) attended.delete(key);
      for (const key of lastUnkeyedNotification.keys())
        if (!keys.has(key)) lastUnkeyedNotification.delete(key);
    },
    clear(): void {
      for (const key of releases.keys()) cancel(key);
      handled.clear();
      attended.clear();
      lastUnkeyedNotification.clear();
    },
  };
}
