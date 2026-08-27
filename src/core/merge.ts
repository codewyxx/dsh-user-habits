/**
 * Merge an extraction result into a UserHabitProfile.
 *
 * Pure logic, no I/O, so it can be unit-tested without DSH or storage.
 */
import { applyOccurrence } from './confidence.ts'
import type {
  ExtractionResult,
  HabitScope,
  HabitSummary,
  HabitTag,
  UserHabitProfile,
} from './types.ts'

function sameScope(a: HabitScope, b: HabitScope): boolean {
  return a.projectId === b.projectId && a.scene === b.scene
}

function nextNumericId(existing: readonly string[], prefix: string): string {
  let max = 0
  const marker = `${prefix}_`
  for (const id of existing) {
    if (!id.startsWith(marker)) continue
    const value = Number(id.slice(marker.length))
    if (Number.isFinite(value)) max = Math.max(max, value)
  }
  return `${marker}${String(max + 1).padStart(3, '0')}`
}

function scopeFor(level: ExtractionResult['tags'][number]['level'], scope: HabitScope, projectId: string | null | undefined): HabitScope {
  if (level === 'project' && projectId) {
    return { ...scope, projectId }
  }
  return { ...scope }
}

function findTag(profile: UserHabitProfile, tag: string, level: HabitTag['level'], scope: HabitScope): HabitTag | undefined {
  return profile.tags.find((existing) => {
    if (existing.status === 'deleted') return false
    if (existing.level !== level) return false
    if (existing.tag !== tag) return false
    return sameScope(existing.scope, scope)
  })
}

function findSummary(profile: UserHabitProfile, scope: HabitScope): HabitSummary | undefined {
  return profile.summaries.find((summary) => sameScope(summary.scope, scope))
}

/**
 * Merge tags/summary from one extracted session into the profile.
 *
 * Rules:
 * - same tag + same level + same scope -> increase occurrences and merge confidence;
 * - a user-disabled tag is not re-enabled automatically;
 * - a summary is created or updated for the same scope;
 * - deleted tags/summaries are treated as absent.
 */
export function mergeExtraction(
  profile: UserHabitProfile,
  result: ExtractionResult,
  sessionId: string,
  nowIso: string,
  projectId?: string | null,
): UserHabitProfile {
  const next: UserHabitProfile = structuredClone(profile)

  for (const input of result.tags) {
    const scope = scopeFor(input.level, input.scope, projectId)
    const existing = findTag(next, input.tag, input.level, scope)

    if (existing) {
      if (existing.status === 'disabled') continue
      const updated = applyOccurrence(existing, input.confidence, nowIso, sessionId)
      const index = next.tags.indexOf(existing)
      next.tags[index] = updated
      continue
    }

    const id = nextNumericId(next.tags.map((tag) => tag.id), 'tag')
    next.tags.push({
      id,
      level: input.level,
      scope,
      tag: input.tag,
      confidence: input.confidence,
      occurrences: 1,
      sourceSessions: [sessionId],
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      status: 'active',
      userEdited: false,
    })
  }

  if (result.summary) {
    const scope = scopeFor('project', { projectId: null, scene: null }, projectId)
    const existing = findSummary(next, scope)
    if (existing) {
      if (existing.status === 'disabled') {
        // Do not overwrite a user-disabled summary.
      } else {
        const index = next.summaries.indexOf(existing)
        const sourceSessions = existing.sourceSessions.includes(sessionId)
          ? existing.sourceSessions
          : [...existing.sourceSessions, sessionId]
        next.summaries[index] = {
          ...existing,
          content: result.summary,
          sourceSessions,
          updatedAt: nowIso,
        }
      }
    } else {
      next.summaries.push({
        id: nextNumericId(next.summaries.map((summary) => summary.id), 'summary'),
        scope,
        content: result.summary,
        sourceSessions: [sessionId],
        updatedAt: nowIso,
        status: 'active',
      })
    }
  }

  next.updatedAt = nowIso
  return next
}
