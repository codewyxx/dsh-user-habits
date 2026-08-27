import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { JsonUserHabitsStore } from '../../src/host/json-store.ts'
import type { SessionHabitArchive } from '../../src/core/types.ts'

const tempDirs: string[] = []

async function tempStore(): Promise<{ store: JsonUserHabitsStore; dir: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-user-habits-'))
  tempDirs.push(dir)
  return { store: new JsonUserHabitsStore(dir), dir }
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('JsonUserHabitsStore', () => {
  it('loads an empty profile when nothing exists', async () => {
    const { store } = await tempStore()
    const profile = await store.loadProfile()
    expect(profile.tags).toEqual([])
    expect(profile.summaries).toEqual([])
  })

  it('persists a profile', async () => {
    const { store } = await tempStore()
    const profile = await store.loadProfile()
    profile.tags.push({
      id: 'tag_001',
      level: 'user',
      scope: { projectId: null, scene: null },
      tag: '偏好中文',
      confidence: 0.8,
      occurrences: 1,
      sourceSessions: ['s1'],
      firstSeenAt: '2026-01-01T00:00:00.000Z',
      lastSeenAt: '2026-01-01T00:00:00.000Z',
      status: 'active',
      userEdited: false,
    })
    await store.saveProfile(profile)

    const reloaded = await store.loadProfile()
    expect(reloaded.tags).toHaveLength(1)
    expect(reloaded.tags[0]?.tag).toBe('偏好中文')
  })

  it('persists a session archive by session id', async () => {
    const { store } = await tempStore()
    const archive: SessionHabitArchive = {
      sessionId: 'session-1',
      projectId: 'p1',
      scene: 'coding',
      status: 'extracted',
      lastActivityAt: '2026-01-01T00:00:00.000Z',
      extractedAt: '2026-01-01T00:00:00.000Z',
      signals: { languages: ['zh'], tools: ['bash'], fileTypes: ['.ts'], commandPatterns: [] },
      tagsExtracted: [],
    }
    await store.saveSessionArchive(archive)

    const loaded = await store.loadSessionArchive('session-1')
    expect(loaded?.status).toBe('extracted')
    expect(loaded?.signals.tools).toEqual(['bash'])
  })
})
