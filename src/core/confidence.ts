/**
 * Confidence and decay helpers for habit tags.
 *
 * All functions are pure and operate on primitive values so they can be unit
 * tested without DSH or storage dependencies.
 */
import type { HabitTag, UserHabitProfile, UserHabitsSettings } from './types.ts'

export const DEFAULT_SETTINGS: UserHabitsSettings = {
  idleMinutes: 15,
  signalFlushIntervalMinutes: 10,
  signalFlushTurnCount: 25,
  coreTagLimit: 5,
  skillMinSessions: 3,
  skillMinHighConfidenceTags: 3,
  decayDays: 30,
  decayFactor: 0.5,
}

export const MAX_CONFIDENCE = 0.95
export const MIN_CONFIDENCE = 0.05

export function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) return MIN_CONFIDENCE
  return Math.min(MAX_CONFIDENCE, Math.max(MIN_CONFIDENCE, value))
}

/**
 * Merge a newly observed tag confidence into an existing tag.
 *
 * Uses a simple weighted average. The more times a tag has been seen, the
 * slower a single noisy observation can move it.
 */
export function mergeConfidence(
  current: number,
  newConfidence: number,
  occurrences: number,
): number {
  const weight = Math.min(0.5, 0.5 / Math.max(1, occurrences))
  return clampConfidence(current * (1 - weight) + newConfidence * weight)
}

/**
 * Record one more occurrence of a tag.
 *
 * Returns a new tag object; does not mutate the input.
 */
export function applyOccurrence(
  tag: HabitTag,
  newConfidence: number,
  nowIso: string,
  sessionId: string,
): HabitTag {
  const occurrences = tag.occurrences + 1
  const sourceSessions = tag.sourceSessions.includes(sessionId)
    ? tag.sourceSessions
    : [...tag.sourceSessions, sessionId]
  return {
    ...tag,
    confidence: mergeConfidence(tag.confidence, newConfidence, tag.occurrences),
    occurrences,
    sourceSessions,
    lastSeenAt: nowIso,
  }
}

/**
 * Apply time-based decay.
 *
 * The default policy is: after `decayDays` without seeing the tag again, its
 * confidence is multiplied by `decayFactor` for each full decay period.
 * User-edited tags are intentionally exempted by the caller when desired.
 */
export function applyDecay(
  tag: HabitTag,
  nowIso: string,
  settings: UserHabitsSettings = DEFAULT_SETTINGS,
): HabitTag {
  if (tag.userEdited) return tag
  const last = Date.parse(tag.lastSeenAt)
  const now = Date.parse(nowIso)
  if (!Number.isFinite(last) || !Number.isFinite(now) || now <= last) return tag
  const elapsedDays = (now - last) / 86_400_000
  if (elapsedDays < settings.decayDays) return tag
  const periods = Math.floor(elapsedDays / settings.decayDays)
  const factor = Math.pow(settings.decayFactor, periods)
  return {
    ...tag,
    confidence: clampConfidence(tag.confidence * factor),
  }
}

/** Merge user-tunable settings over the built-in defaults. */
export function resolveSettings(profile: Pick<UserHabitProfile, 'settings'>): UserHabitsSettings {
  return { ...DEFAULT_SETTINGS, ...profile.settings }
}

/** Apply time-based decay to every active tag in a profile. */
export function applyProfileDecay(
  profile: UserHabitProfile,
  nowIso: string,
  settings: UserHabitsSettings = DEFAULT_SETTINGS,
): UserHabitProfile {
  const tags = profile.tags.map((tag) => applyDecay(tag, nowIso, settings))
  return { ...profile, tags, updatedAt: nowIso }
}

/** Return tags eligible for new-session core injection. */
export function pickCoreTags(
  tags: readonly HabitTag[],
  limit: number = DEFAULT_SETTINGS.coreTagLimit,
): HabitTag[] {
  return tags
    .filter((tag) => tag.status === 'active')
    .filter((tag) => tag.confidence >= 0.5)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, limit)
}
