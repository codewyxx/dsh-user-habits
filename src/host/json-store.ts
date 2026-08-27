/**
 * Local JSON store for dsh-user-habits.
 *
 * Data layout (MVP):
 *
 *   $DSH_HOME/plugins/dsh-user-habits/
 *   ├── profile.json
 *   └── sessions/<sessionId>.json
 *
 * Writes are atomic (temp file + rename). Missing/corrupt profile falls back to
 * an empty profile so a broken file cannot block DSH startup.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { UserHabitsStore } from '../core/store.ts'
import type { SessionHabitArchive, UserHabitProfile } from '../core/types.ts'

export function defaultDataDir(): string {
  const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  return join(dshHome, 'plugins', 'dsh-user-habits')
}

function emptyProfile(): UserHabitProfile {
  return {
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

export class JsonUserHabitsStore implements UserHabitsStore {
  constructor(private readonly dataDir: string = defaultDataDir()) {}

  private profilePath(): string {
    return join(this.dataDir, 'profile.json')
  }

  private sessionPath(sessionId: string): string {
    return join(this.dataDir, 'sessions', `${encodeURIComponent(sessionId)}.json`)
  }

  private async ensureDir(file: string): Promise<void> {
    await mkdir(dirname(file), { recursive: true })
  }

  private async atomicWrite(file: string, value: unknown): Promise<void> {
    await this.ensureDir(file)
    const tmp = `${file}.tmp`
    await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    await rename(tmp, file)
  }

  async loadProfile(): Promise<UserHabitProfile> {
    try {
      const raw = await readFile(this.profilePath(), 'utf8')
      const parsed = JSON.parse(raw) as UserHabitProfile
      if (!Array.isArray(parsed.tags) || !Array.isArray(parsed.summaries)) {
        return emptyProfile()
      }
      return parsed
    } catch {
      return emptyProfile()
    }
  }

  async saveProfile(profile: UserHabitProfile): Promise<void> {
    await this.atomicWrite(this.profilePath(), profile)
  }

  async loadSessionArchive(sessionId: string): Promise<SessionHabitArchive | null> {
    try {
      const raw = await readFile(this.sessionPath(sessionId), 'utf8')
      return JSON.parse(raw) as SessionHabitArchive
    } catch {
      return null
    }
  }

  async saveSessionArchive(archive: SessionHabitArchive): Promise<void> {
    await this.atomicWrite(this.sessionPath(archive.sessionId), archive)
  }
}
