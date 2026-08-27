/**
 * Core data model for dsh-user-habits.
 *
 * These types are intentionally framework-free so they can be unit-tested and
 * shared between the host half and the browser half.
 */

/** Habit scope level. */
export type HabitLevel = 'user' | 'project' | 'scene'

/** Scene classification used for scene-level habits and skill drafts. */
export type SceneKind = 'coding' | 'writing' | 'data' | 'ops' | 'general'

/** Status of a tag. `deleted` is a soft-delete state. */
export type TagStatus = 'active' | 'disabled' | 'deleted'

/** Status of a generated skill draft. */
export type SkillStatus = 'draft' | 'enabled' | 'disabled' | 'deleted'

/** Status of a per-session extraction record. */
export type SessionArchiveStatus = 'pending' | 'extracted' | 'failed' | 'skipped'

export interface HabitScope {
  /** Project/workspace id; null means the tag applies globally (user level). */
  projectId?: string | null
  /** Scene kind; null means the tag is not scene-specific. */
  scene?: SceneKind | null
}

export interface HabitTag {
  id: string
  level: HabitLevel
  scope: HabitScope
  tag: string
  confidence: number
  occurrences: number
  sourceSessions: string[]
  firstSeenAt: string
  lastSeenAt: string
  status: TagStatus
  /** True after the user manually edited this tag. */
  userEdited: boolean
}

export interface HabitSummary {
  id: string
  scope: HabitScope
  content: string
  sourceSessions: string[]
  updatedAt: string
  status: 'active' | 'disabled'
}

export interface HabitSkill {
  id: string
  scope: HabitScope
  title: string
  description: string
  content: string
  sourceSessions: string[]
  status: SkillStatus
  createdAt: string
  updatedAt: string
}

/** How a session chooses its habit base. */
export type HabitBaseMode = 'none' | 'core' | 'custom'

/** Per-session habit-base selection. */
export interface SessionBaseChoice {
  mode: HabitBaseMode
  tagIds?: string[]
  updatedAt: string
}

export interface UserHabitProfile {
  schemaVersion: 1
  updatedAt: string
  tags: HabitTag[]
  summaries: HabitSummary[]
  skills: HabitSkill[]
  excludedSessions: string[]
  /** Per-session habit-base selections (sessionId -> choice). */
  sessionBases?: Record<string, SessionBaseChoice>
  /** User-tunable plugin settings (merged over DEFAULT_SETTINGS). */
  settings?: Partial<UserHabitsSettings>
}

/** Lightweight behavioral signals collected during a session. */
export interface SessionSignals {
  languages: string[]
  tools: string[]
  fileTypes: string[]
  commandPatterns: string[]
}

/** Per-session extraction record. */
export interface SessionHabitArchive {
  sessionId: string
  projectId?: string | null
  scene?: SceneKind | null
  status: SessionArchiveStatus
  lastActivityAt: string
  extractedAt?: string | null
  signals: SessionSignals
  tagsExtracted: string[]
  summaryId?: string | null
}

/** Settings for the plugin. */
export interface UserHabitsSettings {
  idleMinutes: number
  signalFlushIntervalMinutes: number
  signalFlushTurnCount: number
  coreTagLimit: number
  skillMinSessions: number
  skillMinHighConfidenceTags: number
  decayDays: number
  decayFactor: number
}

/** One tag produced by an extractor before it is merged into the profile. */
export interface ExtractedTagInput {
  level: HabitLevel
  scope: HabitScope
  tag: string
  confidence: number
}

/** Result of one session extraction (rule-based MVP or LLM later). */
export interface ExtractionResult {
  tags: ExtractedTagInput[]
  summary?: string
}
