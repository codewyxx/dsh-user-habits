import { describe, expect, it } from 'vitest'
import {
  applyDecay,
  applyOccurrence,
  applyProfileDecay,
  clampConfidence,
  DEFAULT_SETTINGS,
  mergeConfidence,
  pickCoreTags,
} from '../../src/core/confidence.ts'
import type { HabitTag } from '../../src/core/types.ts'

const BASE: HabitTag = {
  id: 'tag_001',
  level: 'user',
  scope: { projectId: null, scene: 'coding' },
  tag: '鍋忓ソ涓枃娉ㄩ噴',
  confidence: 0.8,
  occurrences: 1,
  sourceSessions: ['s1'],
  firstSeenAt: '2026-01-01T00:00:00.000Z',
  lastSeenAt: '2026-01-01T00:00:00.000Z',
  status: 'active',
  userEdited: false,
}

describe('confidence helpers', () => {
  it('clamps confidence to [0.05, 0.95]', () => {
    expect(clampConfidence(2)).toBe(0.95)
    expect(clampConfidence(-1)).toBe(0.05)
    expect(clampConfidence(0.5)).toBe(0.5)
  })

  it('merges confidence with a weighted average', () => {
    const merged = mergeConfidence(0.8, 0.9, 1)
    expect(merged).toBeGreaterThan(0.8)
    expect(merged).toBeLessThanOrEqual(0.95)
  })

  it('applyOccurrence increments count and records source session', () => {
    const next = applyOccurrence(BASE, 0.9, '2026-02-01T00:00:00.000Z', 's2')
    expect(next.occurrences).toBe(2)
    expect(next.sourceSessions).toContain('s2')
    expect(next.lastSeenAt).toBe('2026-02-01T00:00:00.000Z')
  })

  it('applyDecay reduces confidence after a full decay period', () => {
    const stale = applyOccurrence(BASE, 0.8, '2026-01-01T00:00:00.000Z', 's1')
    const decayed = applyDecay(stale, '2026-02-10T00:00:00.000Z', DEFAULT_SETTINGS)
    expect(decayed.confidence).toBeLessThan(stale.confidence)
  })

  it('applyDecay leaves user-edited tags untouched', () => {
    const edited = { ...BASE, userEdited: true }
    const decayed = applyDecay(edited, '2026-06-01T00:00:00.000Z', DEFAULT_SETTINGS)
    expect(decayed.confidence).toBe(edited.confidence)
  })

    it('pickCoreTags returns active high-confidence tags sorted by confidence', () => {
      const tags: HabitTag[] = [
        { ...BASE, id: 'a', confidence: 0.4, status: 'active' },
        { ...BASE, id: 'b', confidence: 0.9, status: 'active' },
        { ...BASE, id: 'c', confidence: 0.7, status: 'disabled' },
        { ...BASE, id: 'd', confidence: 0.8, status: 'active' },
      ]
      const picked = pickCoreTags(tags, 2)
      expect(picked.map((tag) => tag.id)).toEqual(['b', 'd'])
    })

    it('applyProfileDecay decays stale tags in a profile', () => {
      const profile = {
        schemaVersion: 1 as const,
        updatedAt: '2026-01-01T00:00:00.000Z',
        tags: [{ ...BASE, lastSeenAt: '2026-01-01T00:00:00.000Z', confidence: 0.8 }],
        summaries: [],
        skills: [],
        excludedSessions: [],
      }
      const decayed = applyProfileDecay(profile, '2026-02-10T00:00:00.000Z', DEFAULT_SETTINGS)
      expect(decayed.tags[0]?.confidence).toBeLessThan(0.8)
    })
})
