/**
 * Host-side session diffing.
 *
 * The DSH SDK surfaces available in the current local codebase do not expose a
 * guaranteed host-side "session end" event emitter. The reliable host primitive
 * is a session-list snapshot (`ctx.sessions.list()` / `ApiProxy.sessions.list`).
 *
 * This module turns snapshots into events by diffing consecutive polls, and
 * provides a conservative idle detector for sessions that have a timestamp.
 */

export interface SessionSnapshotRow {
  id: string
  running?: boolean
  archived?: boolean
  cwd?: string
  title?: string
  /** Prefer a real last-activity timestamp when the SDK provides one. */
  lastActivityAt?: string | number
  updatedAt?: string | number
}

export type SessionDiffEvent =
  | { type: 'added'; session: SessionSnapshotRow }
  | { type: 'updated'; before: SessionSnapshotRow; after: SessionSnapshotRow }
  | { type: 'removed'; session: SessionSnapshotRow }

export function diffSessions(
  previous: readonly SessionSnapshotRow[],
  next: readonly SessionSnapshotRow[],
): SessionDiffEvent[] {
  const prevById = new Map(previous.map((session) => [session.id, session]))
  const nextById = new Map(next.map((session) => [session.id, session]))

  const events: SessionDiffEvent[] = []

  for (const session of next) {
    const before = prevById.get(session.id)
    if (before === undefined) {
      events.push({ type: 'added', session })
    } else if (!sameSession(before, session)) {
      events.push({ type: 'updated', before, after: session })
    }
  }

  for (const session of previous) {
    if (!nextById.has(session.id)) {
      events.push({ type: 'removed', session })
    }
  }

  return events
}

export function toTimestamp(value: string | number | undefined): number | null {
  if (value === undefined) return null
  const parsed = typeof value === 'number' ? value : Date.parse(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Returns sessions that are not running and have been idle for >= idleMs. */
export function detectIdleSessions(
  sessions: readonly SessionSnapshotRow[],
  nowIso: string,
  idleMs: number,
): SessionSnapshotRow[] {
  const now = Date.parse(nowIso)
  if (!Number.isFinite(now)) return []

  return sessions.filter((session) => {
    if (session.running === true) return false
    if (session.archived === true) return false
    const last = toTimestamp(session.lastActivityAt ?? session.updatedAt)
    if (last === null) return false
    return now - last >= idleMs
  })
}

function sameSession(a: SessionSnapshotRow, b: SessionSnapshotRow): boolean {
  return (
    a.running === b.running &&
    a.archived === b.archived &&
    a.cwd === b.cwd &&
    a.title === b.title &&
    a.lastActivityAt === b.lastActivityAt &&
    a.updatedAt === b.updatedAt
  )
}

/** Small stateful tracker for host polling loops. */
export class SessionTracker {
  private current: readonly SessionSnapshotRow[] = []

  /** Feed a new snapshot; returns events since the last feed. */
  update(next: readonly SessionSnapshotRow[]): SessionDiffEvent[] {
    const events = diffSessions(this.current, next)
    this.current = next.map((session) => ({ ...session }))
    return events
  }

  snapshot(): readonly SessionSnapshotRow[] {
    return this.current
  }
}
