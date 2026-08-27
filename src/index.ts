/**
 * dsh-user-habits — host half.
 *
 * M1 uses the official DSH host session service (`@deepseek-ai/dsh-session`):
 *
 * - `ctx.sessions` is a `SessionStore` (`list()`, `get()`, `create()`, ...);
 * - lifecycle events:
 *   - `session/created`  — a session entered the store;
 *   - `session/disposed` — a session left the store (the closest thing to a
 *     host-side "session ended" signal);
 *   - `session/event`    — every append to a session log (activity + signals);
 *   - `session/flush`    — durability checkpoint.
 *
 * M1 scope:
 * - track session archives in memory;
 * - collect lightweight signals from session events;
 * - mark a session "extracted" when it is disposed;
 * - detect idle live sessions and log them as extraction candidates.
 *
 * The actual LLM tag/summary extraction is intentionally stubbed and will be
 * wired in a follow-up commit.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import { DEFAULT_SETTINGS } from './core/confidence.ts'
import type { SessionHabitArchive, SessionSignals } from './core/types.ts'

export const name = 'user-habits'

const POLL_INTERVAL_MS = 30_000

function sessionIdOf(session: Session): string {
  return session.id
}

function cwdOf(session: Session): string | undefined {
  return session.header.cwd
}

function lastActivityAt(session: Session): number {
  const last = session.events[session.events.length - 1]
  return last?.time ?? session.header.createdAt
}

function isToolEvent(event: SessionEvent): boolean {
  return event.type.startsWith('tool/')
}

function isUserMessage(event: SessionEvent): boolean {
  return event.type === 'user/message'
}

function emptySignals(): SessionSignals {
  return { languages: [], tools: [], fileTypes: [], commandPatterns: [] }
}

function makeArchive(session: Session): SessionHabitArchive {
  return {
    sessionId: sessionIdOf(session),
    projectId: cwdOf(session) ?? null,
    status: 'pending',
    lastActivityAt: new Date(lastActivityAt(session)).toISOString(),
    signals: emptySignals(),
    tagsExtracted: [],
  }
}

/** Apply the host half of dsh-user-habits. */
export function apply(ctx: Context): void {
  const archives = new Map<string, SessionHabitArchive>()

  const upsertSignals = (session: Session, event: SessionEvent): void => {
    const id = sessionIdOf(session)
    const archive = archives.get(id) ?? makeArchive(session)
    if (isToolEvent(event)) {
      // TODO(M1): normalize the tool name from event.data; for now just record the type.
      const toolName = event.type.replace('tool/', '')
      if (!archive.signals.tools.includes(toolName)) {
        archive.signals.tools.push(toolName)
      }
    }
    if (isUserMessage(event)) {
      // TODO(M1): detect language from message content; for now mark zh/en when possible later.
    }
    archive.lastActivityAt = new Date(event.time).toISOString()
    archives.set(id, archive)
  }

  ctx.on('session/created', (session) => {
    const id = sessionIdOf(session)
    if (!archives.has(id)) {
      archives.set(id, makeArchive(session))
    }
    ctx.logger.info(`[user-habits] session ${id} created`)
  })

  ctx.on('session/event', (session, event) => {
    upsertSignals(session, event)
  })

  ctx.on('session/disposed', (session) => {
    const id = sessionIdOf(session)
    const archive = archives.get(id) ?? makeArchive(session)
    archive.status = 'extracted'
    archives.set(id, archive)
    // TODO(M1): run LLM extraction here (tags + summary + optional skill draft).
    ctx.logger.info(`[user-habits] session ${id} disposed and marked extracted`)
  })

  ctx.on('session/flush', (session) => {
    // Persistence checkpoint. Later this is where we flush extracted archives
    // to local JSON storage.
    void session
  })

  // Idle detection: DSH has no "idle" event, so poll live sessions and compare
  // the last event timestamp against the configured idle window.
  ctx.effect(() => {
    const pollIdle = (): void => {
      try {
        const now = Date.now()
        for (const session of ctx.sessions.list()) {
          const id = sessionIdOf(session)
          const last = lastActivityAt(session)
          const idleMs = DEFAULT_SETTINGS.idleMinutes * 60_000
          if (now - last >= idleMs && archives.get(id)?.status === 'pending') {
            const archive = archives.get(id) ?? makeArchive(session)
            archive.status = 'extracted'
            archives.set(id, archive)
            // TODO(M1): run extraction for idle sessions too.
            ctx.logger.info(`[user-habits] session ${id} idle and marked extracted`)
          }
        }
      } catch (error) {
        ctx.logger.warn(`[user-habits] idle poll failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    pollIdle()
    const timer = setInterval(pollIdle, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, 'user-habits: idle poll')
}
