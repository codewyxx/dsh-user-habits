/**
 * dsh-user-habits — host half.
 *
 * M1 uses the official DSH host session service (`@deepseek-ai/dsh-session`):
 *
 * - `ctx.sessions` is a `SessionStore` (`list()`, `get()`, `create()`, ...);
 * - lifecycle events:
 *   - `session/created`  — a session entered the store;
 *   - `session/disposed` — a session left the store (host-side "session ended");
 *   - `session/event`    — every append to a session log (activity + signals);
 *   - `session/flush`    — durability checkpoint.
 *
 * M1 scope:
 * - track session archives in memory + persist to local JSON;
 * - collect lightweight signals from session events;
 * - run the rule-based extractor on `session/disposed` and idle sessions;
 * - merge extracted tags/summary into the local profile.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Session, SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { clampConfidence, DEFAULT_SETTINGS } from './core/confidence.ts'
import { mergeExtraction } from './core/merge.ts'
import type { SessionHabitArchive, SessionSignals, UserHabitProfile } from './core/types.ts'
import { RuleBasedExtractor } from './host/extractor.ts'
import { JsonUserHabitsStore } from './host/json-store.ts'
import { makeRoutes } from './host/routes.ts'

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
  const store = new JsonUserHabitsStore()
  const extractor = new RuleBasedExtractor()
  const archives = new Map<string, SessionHabitArchive>()
  const finalizing = new Set<string>()

  const upsertSignals = (session: Session, event: SessionEvent): void => {
    const id = sessionIdOf(session)
    const archive = archives.get(id) ?? makeArchive(session)
    if (isToolEvent(event)) {
      const toolName = event.type.replace('tool/', '')
      if (!archive.signals.tools.includes(toolName)) {
        archive.signals.tools.push(toolName)
      }
    }
    if (isUserMessage(event)) {
      // TODO(M1): detect language from message content.
    }
    archive.lastActivityAt = new Date(event.time).toISOString()
    archives.set(id, archive)
  }

  const finalizeSession = async (session: Session): Promise<void> => {
    const id = sessionIdOf(session)
    if (finalizing.has(id)) return
    finalizing.add(id)
    try {
      const profile = await store.loadProfile()
      if (profile.excludedSessions.includes(id)) {
        const archive = archives.get(id) ?? (await store.loadSessionArchive(id)) ?? makeArchive(session)
        archive.status = 'skipped'
        await store.saveSessionArchive(archive)
        return
      }

      const archive = archives.get(id) ?? (await store.loadSessionArchive(id)) ?? makeArchive(session)
      if (archive.status === 'extracted' || archive.status === 'skipped') return

      const result = await extractor.extract({ session, archive })
      const now = new Date().toISOString()
      const nextProfile = mergeExtraction(profile, result, id, now, archive.projectId)
      await store.saveProfile(nextProfile)

      archive.status = 'extracted'
      archive.extractedAt = now
      archive.tagsExtracted = result.tags.map((tag) => tag.tag)
      await store.saveSessionArchive(archive)
      archives.set(id, archive)

      ctx.logger.info(`[user-habits] session ${id} extracted (${result.tags.length} tags)`)
    } catch (error) {
      ctx.logger.warn(`[user-habits] extraction failed for ${sessionIdOf(session)}: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      finalizing.delete(id)
    }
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
    void finalizeSession(session)
  })

  ctx.on('session/flush', (session) => {
    // Persistence checkpoint. Later this is where we flush buffered archives.
    void session
  })

  const mutateProfile = async (mutator: (profile: UserHabitProfile) => void): Promise<void> => {
    const profile = await store.loadProfile()
    mutator(profile)
    await store.saveProfile(profile)
  }

  // Route family: health, tags, summaries, tag management, manual extraction.
  ctx.effect(() => {
    const disposers = makeRoutes({
      loadProfile: () => store.loadProfile(),
      extractSession: async (sessionId) => {
        const session = ctx.sessions.get(sessionId as SessionId)
        if (!session) return { ok: false, error: `session not found: ${sessionId}` }
        await finalizeSession(session)
        const archive = await store.loadSessionArchive(sessionId)
        return { ok: true, status: archive?.status ?? 'unknown' }
      },
      setTagStatus: async (tagId, status) => {
        let found = false
        await mutateProfile((profile) => {
          const tag = profile.tags.find((candidate) => candidate.id === tagId && candidate.status !== 'deleted')
          if (tag) {
            tag.status = status
            found = true
          }
        })
        return found ? { ok: true } : { ok: false, error: `tag not found: ${tagId}` }
      },
      deleteTag: async (tagId) => {
        let found = false
        await mutateProfile((profile) => {
          const tag = profile.tags.find((candidate) => candidate.id === tagId && candidate.status !== 'deleted')
          if (tag) {
            tag.status = 'deleted'
            found = true
          }
        })
        return found ? { ok: true } : { ok: false, error: `tag not found: ${tagId}` }
      },
      updateTag: async (tagId, patch) => {
        let found = false
        await mutateProfile((profile) => {
          const tag = profile.tags.find((candidate) => candidate.id === tagId && candidate.status !== 'deleted')
          if (tag) {
            if (patch.tag !== undefined) tag.tag = patch.tag
            if (patch.confidence !== undefined) tag.confidence = clampConfidence(patch.confidence)
            tag.userEdited = true
            found = true
          }
        })
        return found ? { ok: true } : { ok: false, error: `tag not found: ${tagId}` }
      },
    }).map((route) => ctx.webServer.register(route))
    return () => {
      for (const dispose of disposers) dispose()
    }
  }, 'user-habits: routes')

  // Idle detection: DSH has no idle event, so poll live sessions and compare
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
            void finalizeSession(session)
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
