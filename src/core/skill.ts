/**
 * Scene-skill generation thresholds.
 *
 * A skill draft is only produced when a `project + scene` combination has
 * enough sessions and enough high-confidence tags, so the ecosystem does not
 * drown in low-quality auto-generated skills.
 */
import type { ExtractionResult, HabitScope, HabitSkill, HabitTag, UserHabitProfile, UserHabitsSettings } from './types.ts'
import { DEFAULT_SETTINGS, resolveSettings } from './confidence.ts'

const HIGH_CONFIDENCE_THRESHOLD = 0.7

export function collectScopeTags(
  tags: readonly HabitTag[],
  scope: HabitScope,
): HabitTag[] {
  return tags.filter((tag) => {
    if (tag.status !== 'active') return false
    if (scope.projectId !== undefined && tag.scope.projectId !== scope.projectId) return false
    if (scope.scene !== undefined && tag.scope.scene !== scope.scene) return false
    return true
  })
}

export function countSourceSessions(tags: readonly HabitTag[]): number {
  return new Set(tags.flatMap((tag) => tag.sourceSessions)).size
}

export function countHighConfidenceTags(
  tags: readonly HabitTag[],
  minConfidence: number = HIGH_CONFIDENCE_THRESHOLD,
): number {
  return tags.filter((tag) => tag.confidence >= minConfidence).length
}

export function shouldGenerateSkill(
  profile: UserHabitProfile,
  scope: HabitScope,
  settings: UserHabitsSettings = DEFAULT_SETTINGS,
): boolean {
  const tags = collectScopeTags(profile.tags, scope)
  const sessions = countSourceSessions(tags)
  const highConfidence = countHighConfidenceTags(tags)
  return (
    sessions >= settings.skillMinSessions &&
    highConfidence >= settings.skillMinHighConfidenceTags
  )
}

function sameScope(a: HabitScope, b: HabitScope): boolean {
  return a.projectId === b.projectId && a.scene === b.scene
}

/**
 * Automatically append a skill draft when a `project + scene` combination
 * crosses the generation thresholds and no live draft/enabled skill exists for
 * that scope yet.
 */
export function upsertSkillDraft(
  profile: UserHabitProfile,
  scope: HabitScope,
  result: ExtractionResult,
  nowIso: string,
): UserHabitProfile {
  const settings = resolveSettings(profile)
  if (!shouldGenerateSkill(profile, scope, settings)) return profile
  const exists = profile.skills.some((skill) => skill.status !== 'deleted' && sameScope(skill.scope, scope))
  if (exists) return profile

  const tags = collectScopeTags(profile.tags, scope)
  const sourceSessions = Array.from(new Set(tags.flatMap((tag) => tag.sourceSessions)))
  const content = [
    ...result.tags.map((tag) => `- ${tag.tag}`),
    result.summary ? `\n${result.summary}` : '',
  ].filter(Boolean).join('\n')

  const maxId = profile.skills.reduce((max, skill) => {
    const value = Number(skill.id.replace(/^skill_/, ''))
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, 0)

  const skill: HabitSkill = {
    id: `skill_${String(maxId + 1).padStart(3, '0')}`,
    scope,
    title: `${scope.projectId ?? '全局'} ${scope.scene ?? ''} 习惯 Skill`,
    description: '自动生成的场景习惯 Skill 草稿',
    content,
    sourceSessions,
    status: 'draft',
    createdAt: nowIso,
    updatedAt: nowIso,
  }

  return {
    ...profile,
    skills: [...profile.skills, skill],
    updatedAt: nowIso,
  }
}
