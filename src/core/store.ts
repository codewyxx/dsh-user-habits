/**
 * Storage contract for dsh-user-habits.
 *
 * The host half provides a persistent implementation backed by local JSON (or
 * later SQLite). Core code depends only on this interface, keeping tests
 * framework-free.
 */
import type { SessionHabitArchive, UserHabitProfile } from './types.ts'

export interface UserHabitsStore {
  loadProfile(): Promise<UserHabitProfile>
  saveProfile(profile: UserHabitProfile): Promise<void>
  loadSessionArchive(sessionId: string): Promise<SessionHabitArchive | null>
  saveSessionArchive(archive: SessionHabitArchive): Promise<void>
}

/** In-memory store used by tests and as a fallback when disk is unavailable. */
export class MemoryUserHabitsStore implements UserHabitsStore {
  profile: UserHabitProfile
  archives = new Map<string, SessionHabitArchive>()

  constructor(profile?: UserHabitProfile) {
    this.profile = profile ?? {
      schemaVersion: 1,
      updatedAt: new Date(0).toISOString(),
      tags: [],
      summaries: [],
      skills: [],
      excludedSessions: [],
      sessionBases: {},
      settings: {},
    }
  }

  async loadProfile(): Promise<UserHabitProfile> {
    return structuredClone(this.profile)
  }

  async saveProfile(profile: UserHabitProfile): Promise<void> {
    this.profile = structuredClone(profile)
  }

  async loadSessionArchive(sessionId: string): Promise<SessionHabitArchive | null> {
    const value = this.archives.get(sessionId)
    return value ? structuredClone(value) : null
  }

  async saveSessionArchive(archive: SessionHabitArchive): Promise<void> {
    this.archives.set(archive.sessionId, structuredClone(archive))
  }
}
