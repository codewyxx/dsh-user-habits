import { describe, expect, it } from 'vitest'
import { mergeExtraction } from '../../src/core/merge.ts'
import type { UserHabitProfile } from '../../src/core/types.ts'

const EMPTY: UserHabitProfile = {
  schemaVersion: 1,
  updatedAt: '2026-01-01T00:00:00.000Z',
  tags: [],
  summaries: [],
  skills: [],
  excludedSessions: [],
}

describe('mergeExtraction', () => {
  it('adds new tags and a summary', () => {
    const merged = mergeExtraction(
      EMPTY,
      {
        tags: [
          { level: 'project', scope: { projectId: null, scene: 'coding' }, tag: '使用 pnpm test', confidence: 0.8 },
        ],
        summary: '本会话常用 pnpm test 验证。',
      },
      's1',
      '2026-01-02T00:00:00.000Z',
      'p1',
    )

    expect(merged.tags).toHaveLength(1)
    expect(merged.tags[0]?.scope.projectId).toBe('p1')
    expect(merged.summaries[0]?.content).toContain('pnpm test')
  })

  it('merges repeated tags and keeps source sessions', () => {
    const once = mergeExtraction(
      EMPTY,
      {
        tags: [
          { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文', confidence: 0.7 },
        ],
      },
      's1',
      '2026-01-02T00:00:00.000Z',
    )

    const twice = mergeExtraction(
      once,
      {
        tags: [
          { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文', confidence: 0.9 },
        ],
      },
      's2',
      '2026-01-03T00:00:00.000Z',
    )

    expect(twice.tags[0]?.occurrences).toBe(2)
    expect(twice.tags[0]?.sourceSessions).toEqual(['s1', 's2'])
    expect(twice.tags[0]?.confidence).toBeGreaterThan(0.7)
  })

  it('does not re-enable a user-disabled tag', () => {
    const withDisabled = mergeExtraction(
      EMPTY,
      {
        tags: [
          { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文', confidence: 0.8 },
        ],
      },
      's1',
      '2026-01-02T00:00:00.000Z',
    )
    withDisabled.tags[0]!.status = 'disabled'

    const merged = mergeExtraction(
      withDisabled,
      {
        tags: [
          { level: 'user', scope: { projectId: null, scene: null }, tag: '偏好中文', confidence: 0.9 },
        ],
      },
      's2',
      '2026-01-03T00:00:00.000Z',
    )

    expect(merged.tags[0]?.status).toBe('disabled')
    expect(merged.tags[0]?.occurrences).toBe(1)
  })
})
