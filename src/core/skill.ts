/**
 * Scene-skill generation thresholds.
 *
 * A skill draft is only produced when a `project + scene` combination has
 * enough sessions and enough high-confidence tags, so the ecosystem does not
 * drown in low-quality auto-generated skills.
 */
import type { HabitScope, HabitTag, UserHabitProfile, UserHabitsSettings } from './types.ts'
import { DEFAULT_SETTINGS } from './confidence.ts'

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
