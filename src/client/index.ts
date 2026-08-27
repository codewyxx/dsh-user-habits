/**
 * dsh-user-habits — browser half.
 *
 * Runs in the Web GUI. Future implementation will include:
 *
 * - settings-page section "用户习惯基底";
 * - tag/summary/skill management UI;
 * - new-session base selector (none / core / custom);
 * - per-session injection indicator with one-click disable.
 *
 * The current file is a scaffold placeholder.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'

/** Cordis services required by this plugin's browser half. */
export const inject: string[] = []

/** Apply the browser half of dsh-user-habits. */
export function apply(_ctx: ClientContext): void {
  // TODO(M1): register settings section and new-session base selector.
}
