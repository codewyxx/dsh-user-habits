import { describe, expect, it } from 'vitest'
import {
  detectIdleSessions,
  diffSessions,
  SessionTracker,
  type SessionSnapshotRow,
} from '../../src/core/session-tracker.ts'

const s1: SessionSnapshotRow = { id: 's1', running: true, cwd: '/p1', title: 't1' }
const s2: SessionSnapshotRow = { id: 's2', running: false, cwd: '/p2', title: 't2' }

describe('session tracker', () => {
  it('emits added / updated / removed events', () => {
    const events = diffSessions([s1, s2], [{ ...s1, running: false }, { id: 's3', running: true }])
    expect(events).toContainEqual({ type: 'updated', before: s1, after: { ...s1, running: false } })
    expect(events).toContainEqual({ type: 'added', session: { id: 's3', running: true } })
    expect(events).toContainEqual({ type: 'removed', session: s2 })
  })

  it('detects idle non-running sessions', () => {
    const stale: SessionSnapshotRow = {
      id: 's1',
      running: false,
      lastActivityAt: '2026-01-01T00:00:00.000Z',
    }
    const active: SessionSnapshotRow = {
      id: 's2',
      running: true,
      lastActivityAt: '2026-01-01T00:00:00.000Z',
    }
    const idle = detectIdleSessions([stale, active], '2026-01-01T00:16:00.000Z', 15 * 60_000)
    expect(idle.map((session) => session.id)).toEqual(['s1'])
  })

  it('tracks state across updates', () => {
    const tracker = new SessionTracker()
    expect(tracker.update([s1])).toHaveLength(1)
    expect(tracker.update([s1, s2])).toHaveLength(1)
    expect(tracker.snapshot()).toHaveLength(2)
  })
})
