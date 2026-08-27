/**
 * dsh-user-habits — host half.
 *
 * Runs in the DSH host process. This is where the real work will live:
 *
 * - session lifecycle listeners (start / finish / archive / idle);
 * - lightweight signal collection;
 * - extraction orchestration (tags + summaries + skill drafts);
 * - local storage;
 * - query/management APIs for the browser half.
 *
 * The current file is a scaffold placeholder; implementation lands in M1.
 */
import type { Context } from '@deepseek-ai/cordis'

export const name = 'user-habits'

/** Apply the host half of dsh-user-habits. */
export function apply(ctx: Context): void {
  // TODO(M1): initialize local store, register session listeners, schedule
  // idle finalization, expose query APIs, and respect excluded sessions.
  void ctx
}
