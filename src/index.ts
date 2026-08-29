/**
 * dsh-user-habits 闂?host half.
 *
 * M1 uses the official DSH host session service (`@deepseek-ai/dsh-session`):
 *
 * - `ctx.sessions` is a `SessionStore` (`list()`, `get()`, `create()`, ...);
 * - lifecycle events:
 *   - `session/created`  闂?a session entered the store;
 *   - `session/disposed` 闂?a session left the store (host-side "session ended");
 *   - `session/event`    闂?every append to a session log (activity + signals);
 *   - `session/flush`    闂?durability checkpoint.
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
import type {} from '@deepseek-ai/dsh-system-prompt'
import { applyProfileDecay, clampConfidence, DEFAULT_SETTINGS, pickCoreTags, resolveSettings } from './core/confidence.ts'
import { formatInjection, pickSummary } from './core/injection.ts'
import { mergeExtraction } from './core/merge.ts'
import { upsertSkillDraft } from './core/skill.ts'
import type { SessionHabitArchive, SessionSignals, UserHabitProfile, UserHabitsSettings } from './core/types.ts'
import { LlmExtractor, RuleBasedExtractor } from './host/extractor.ts'
import { JsonUserHabitsStore } from './host/json-store.ts'
import { makeRoutes } from './host/routes.ts'
import { removeSkillFile, writeSkillFile } from './host/skill-writer.ts'

export const name = 'user-habits'

/** Required host services. */
export const inject = ['systemPrompt', 'llm', 'webServer', 'sessions']

const POLL_INTERVAL_MS = 30_000
/** After a session finishes its last turn, extract once this quiet window passes. */
const QUIET_AFTER_END_MS = 2 * 60_000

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
  const extractor = new LlmExtractor(
    (options) => ctx.llm.stream(options),
    new RuleBasedExtractor(),
    { warn: (message) => ctx.logger.warn(message) },
  )
  const archives = new Map<string, SessionHabitArchive>()
  const finalizing = new Set<string>()
  let profileCache: UserHabitProfile | undefined
  void store.loadProfile().then((profile) => {
    profileCache = applyProfileDecay(profile, new Date().toISOString(), resolveSettings(profile))
  })

  const upsertSignals = (session: Session, event: SessionEvent): void => {
    const id = sessionIdOf(session)
    const archive = archives.get(id) ?? makeArchive(session)
    if (isToolEvent(event)) {
      if (event.type === 'tool/call') {
        const toolName = (event.data as { name?: string }).name
        if (typeof toolName === 'string' && toolName !== '' && !archive.signals.tools.includes(toolName)) {
          archive.signals.tools.push(toolName)
        }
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
        const decayedProfile = applyProfileDecay(profile, new Date().toISOString(), resolveSettings(profile))
      if (decayedProfile.excludedSessions.includes(id)) {
        const archive = archives.get(id) ?? (await store.loadSessionArchive(id)) ?? makeArchive(session)
        archive.status = 'skipped'
        await store.saveSessionArchive(archive)
        return
      }

      const archive = archives.get(id) ?? (await store.loadSessionArchive(id)) ?? makeArchive(session)
      if (archive.status === 'extracted' || archive.status === 'skipped') return

      const result = await extractor.extract({ session, archive })
      const now = new Date().toISOString()
      const nextProfile = mergeExtraction(decayedProfile, result, id, now, archive.projectId)
      await store.saveProfile(nextProfile)
        profileCache = nextProfile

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
    profileCache = applyProfileDecay(profile, new Date().toISOString(), resolveSettings(profile))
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
        getSessionBase: async (sessionId) => {
          const profile = await store.loadProfile()
        const decayedProfile = applyProfileDecay(profile, new Date().toISOString(), resolveSettings(profile))
          const base = profile.sessionBases?.[sessionId]
          return base ? { ok: true, base } : { ok: false, error: `no habit base set: ${sessionId}` }
        },
        setSessionBase: async (sessionId, patch) => {
          await mutateProfile((profile) => {
            profile.sessionBases ??= {}
            profile.sessionBases[sessionId] = {
              mode: patch.mode,
              tagIds: patch.tagIds,
              updatedAt: new Date().toISOString(),
            }
          })
          return { ok: true }
        },
          getSettings: async () => {
            const profile = await store.loadProfile()
        const decayedProfile = applyProfileDecay(profile, new Date().toISOString(), resolveSettings(profile))
            return profile.settings ?? {}
          },
          updateSettings: async (patch: Partial<UserHabitsSettings>) => {
            await mutateProfile((profile) => {
              profile.settings ??= {}
              Object.assign(profile.settings, patch)
            })
            return { ok: true }
          },
            listSkills: async () => {
              const profile = await store.loadProfile()
        const decayedProfile = applyProfileDecay(profile, new Date().toISOString(), resolveSettings(profile))
              return profile.skills
            },
             approveSkill: async (skillId) => {
               let found = false
               await mutateProfile((profile) => {
                 const skill = profile.skills.find((candidate) => candidate.id === skillId && candidate.status !== 'deleted')
                 if (skill) { skill.status = 'enabled'; found = true }
               })
               if (!found) return { ok: false, error: `skill not found: ${skillId}` }
               const profile = await store.loadProfile()
               const skill = profile.skills.find((candidate) => candidate.id === skillId && candidate.status === 'enabled')
               if (skill) await writeSkillFile(skill)
               return { ok: true }
             },
             deleteSkill: async (skillId) => {
               let found = false
               await mutateProfile((profile) => {
                 const skill = profile.skills.find((candidate) => candidate.id === skillId && candidate.status !== 'deleted')
                 if (skill) { skill.status = 'deleted'; found = true }
               })
               if (found) await removeSkillFile(skillId)
               return found ? { ok: true } : { ok: false, error: `skill not found: ${skillId}` }
             },
              listExcludedSessions: async () => {
                const profile = await store.loadProfile()
                return profile.excludedSessions
              },
              excludeSession: async (sessionId) => {
                await mutateProfile((profile) => {
                  if (!profile.excludedSessions.includes(sessionId)) profile.excludedSessions.push(sessionId)
                })
                return { ok: true }
              },
              unexcludeSession: async (sessionId) => {
                await mutateProfile((profile) => {
                  profile.excludedSessions = profile.excludedSessions.filter((id) => id !== sessionId)
                })
                return { ok: true }
              },
              updateSummary: async (summaryId, content) => {
                let found = false
                await mutateProfile((profile) => {
                  const summary = profile.summaries.find((candidate) => candidate.id === summaryId && candidate.status !== 'disabled')
                  if (summary) {
                    summary.content = content
                    summary.updatedAt = new Date().toISOString()
                    found = true
                  }
                })
                return found ? { ok: true } : { ok: false, error: `summary not found: ${summaryId}` }
              },
    }).map((route) => ctx.webServer.register(route))
    return () => {
      for (const dispose of disposers) dispose()
    }
  }, 'user-habits: routes')

    // Habit-base injection: a dynamic system-prompt section that emits the
    // selected core/custom habit summary for the current session scope.
    ctx.effect(() => {
      const disposeSection = ctx.systemPrompt.section({
        name: 'plugin:dsh-user-habits',
        order: 160,
        text: (assembleContext) => {
          const sessionId = String(assembleContext.scope ?? '')
          if (sessionId === '' || profileCache === undefined) return ''
          const base = profileCache.sessionBases?.[sessionId]
          if (!base || base.mode === 'none') return ''
          const tags = base.mode === 'custom'
            ? profileCache.tags.filter((tag) => tag.status === 'active' && base.tagIds?.includes(tag.id))
            : pickCoreTags(profileCache.tags, DEFAULT_SETTINGS.coreTagLimit)
          const summary = pickSummary(profileCache.summaries)
          return formatInjection(summary, tags, {
            coreTagLimit: DEFAULT_SETTINGS.coreTagLimit,
          })
        },
      })
      return () => {
        disposeSection()
      }
    }, 'user-habits: system prompt section')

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
            const lastEvent = session.events[session.events.length - 1]
            const quietAfterEnd = lastEvent?.type === 'turn/end'
              && now - lastEvent.time >= QUIET_AFTER_END_MS
            if (archives.get(id)?.status === 'pending' && (quietAfterEnd || now - last >= idleMs)) {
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
