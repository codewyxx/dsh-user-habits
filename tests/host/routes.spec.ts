import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it } from 'vitest'
import { makeRoutes, type HabitsRouteDeps } from '../../src/host/routes.ts'
import type { UserHabitProfile } from '../../src/core/types.ts'

const PROFILE: UserHabitProfile = {
  schemaVersion: 1,
  updatedAt: '2026-01-01T00:00:00.000Z',
  tags: [
    {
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
    },
  ],
  summaries: [],
  skills: [],
  excludedSessions: [],
}

interface FakeRes {
  statusCode: number
  headers: Record<string, string>
  body: string
  end(value: string): void
  setHeader(name: string, value: string): void
}

function fakeReq(method: string, url: string): IncomingMessage {
  return {
    method,
    url,
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage
}

function fakeRes(): FakeRes {
  const res: FakeRes = {
    statusCode: 200,
    headers: {},
    body: '',
    end(value: string) {
      res.body = value
    },
    setHeader(name: string, value: string) {
      res.headers[name] = value
    },
  }
  return res
}

function deps(overrides: Partial<HabitsRouteDeps> = {}): HabitsRouteDeps {
  return {
    loadProfile: async () => PROFILE,
    extractSession: async (sessionId) => ({ ok: true, status: 'extracted', ...(sessionId ? {} : {}) }),
    setTagStatus: async () => ({ ok: true }),
    deleteTag: async () => ({ ok: true }),
    updateTag: async () => ({ ok: true }),
    getSessionBase: async () => ({ ok: false, error: 'not found' }),
    setSessionBase: async () => ({ ok: true }),
    getSettings: async () => ({}),
    updateSettings: async () => ({ ok: true }),
    listSkills: async () => [],
    approveSkill: async () => ({ ok: true }),
    deleteSkill: async () => ({ ok: true }),
    listExcludedSessions: async () => [],
    excludeSession: async () => ({ ok: true }),
    unexcludeSession: async () => ({ ok: true }),
    updateSummary: async () => ({ ok: true }),
    ...overrides,
  }
}

describe('dsh-user-habits routes', () => {
  it('serves health', () => {
    const route = makeRoutes(deps())[0]!
    const res = fakeRes()
    route.handler(fakeReq('GET', '/api/dsh-user-habits/health'), res as unknown as ServerResponse)
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ ok: true })
  })

  it('lists tags', async () => {
    const route = makeRoutes(deps())[0]!
    const res = fakeRes()
    route.handler(fakeReq('GET', '/api/dsh-user-habits/tags'), res as unknown as ServerResponse)
    await new Promise((resolve) => setImmediate(resolve))
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body).tags).toHaveLength(1)
  })

  it('triggers manual extraction', async () => {
    let called = ''
    const route = makeRoutes(deps({
      extractSession: async (sessionId) => {
        called = sessionId
        return { ok: true, status: 'extracted' }
      },
    }))[0]!
    const res = fakeRes()
    route.handler(fakeReq('POST', '/api/dsh-user-habits/sessions/s1/extract'), res as unknown as ServerResponse)
    await new Promise((resolve) => setImmediate(resolve))
    expect(called).toBe('s1')
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body).status).toBe('extracted')
  })

  it('rejects non-loopback clients', () => {
    const route = makeRoutes(deps())[0]!
    const res = fakeRes()
    const req = fakeReq('GET', '/api/dsh-user-habits/health')
    ;(req.socket as { remoteAddress: string }).remoteAddress = '10.0.0.2'
    route.handler(req, res as unknown as ServerResponse)
    expect(res.statusCode).toBe(403)
  })
})
