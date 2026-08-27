import { describe, expect, it } from 'vitest'
import { MemoryUserHabitsStore } from '../../src/core/store.ts'
import type { SessionHabitArchive } from '../../src/core/types.ts'

describe('MemoryUserHabitsStore', () => {
  it('persists profile snapshots', async () => {
    const store = new MemoryUserHabitsStore()
    const profile = await store.loadProfile()
    expect(profile.tags).toEqual([])

    profile.tags.push({
      id: 'tag_1',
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
  })

  it('stores session archives by session id', async () => {
    const store = new MemoryUserHabitsStore()
    const archive: SessionHabitArchive = {
      sessionId: 's1',
      projectId: 'p1',
      scene: 'coding',
      status: 'pending',
      lastActivityAt: '2026-01-01T00:00:00.000Z',
      signals: { languages: ['zh'], tools: ['bash'], fileTypes: ['.ts'], commandPatterns: ['pnpm test'] },
      tagsExtracted: [],
    }
    await store.saveSessionArchive(archive)

    const loaded = await store.loadSessionArchive('s1')
    expect(loaded?.projectId).toBe('p1')
    expect(await store.loadSessionArchive('missing')).toBeNull()
  })
})
