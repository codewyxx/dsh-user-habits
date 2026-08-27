import { describe, expect, it } from 'vitest'
import { shouldGenerateSkill } from '../../src/core/skill.ts'
import type { HabitTag, UserHabitProfile } from '../../src/core/types.ts'

function tag(id: string, projectId: string, scene: 'coding', confidence: number, sessions: string[]): HabitTag {
  return {
    id,
    level: 'project',
    scope: { projectId, scene },
    tag: id,
    confidence,
    occurrences: sessions.length,
    sourceSessions: sessions,
    firstSeenAt: '2026-01-01T00:00:00.000Z',
    lastSeenAt: '2026-01-01T00:00:00.000Z',
    status: 'active',
    userEdited: false,
  }
}

const profile: UserHabitProfile = {
  schemaVersion: 1,
  updatedAt: '2026-01-01T00:00:00.000Z',
  tags: [
    tag('a', 'p1', 'coding', 0.9, ['s1', 's2', 's3']),
    tag('b', 'p1', 'coding', 0.8, ['s1', 's2', 's3']),
    tag('c', 'p1', 'coding', 0.75, ['s1', 's2']),
  ],
  summaries: [],
  skills: [],
  excludedSessions: [],
}

describe('skill generation thresholds', () => {
  it('generates a skill when sessions and high-confidence tags pass thresholds', () => {
    expect(shouldGenerateSkill(profile, { projectId: 'p1', scene: 'coding' })).toBe(true)
  })

  it('does not generate when the scene has too few sessions', () => {
    const fewSessions = {
      ...profile,
      tags: [
        tag('a', 'p1', 'coding', 0.9, ['s1']),
        tag('b', 'p1', 'coding', 0.8, ['s1']),
        tag('c', 'p1', 'coding', 0.75, ['s1']),
      ],
    }
    expect(shouldGenerateSkill(fewSessions, { projectId: 'p1', scene: 'coding' })).toBe(false)
  })

  it('ignores tags from other scopes', () => {
    const mixed = {
      ...profile,
      tags: [...profile.tags, tag('d', 'p2', 'coding', 0.9, ['s9'])],
    }
    expect(shouldGenerateSkill(mixed, { projectId: 'p1', scene: 'coding' })).toBe(true)
  })
})
