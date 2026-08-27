/**
 * /api/dsh-user-habits route family.
 *
 * M1 routes:
 * - GET    /api/dsh-user-habits/health
 * - GET    /api/dsh-user-habits/tags
 * - GET    /api/dsh-user-habits/summaries
 * - PATCH  /api/dsh-user-habits/tags/:id
 * - DELETE /api/dsh-user-habits/tags/:id
 * - POST   /api/dsh-user-habits/tags/:id/disable
 * - POST   /api/dsh-user-habits/tags/:id/enable
 * - POST   /api/dsh-user-habits/sessions/:id/extract
 *
 * Security: loopback-only by default. Later milestones can add the same
 * paired-device cookie allowance used by other dsh-web plugins.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import type { HabitBaseMode, HabitSkill, SessionBaseChoice, UserHabitProfile, UserHabitsSettings } from '../core/types.ts'

export const API_PREFIX = '/api/dsh-user-habits'

export const ROUTES = {
  health: `${API_PREFIX}/health`,
  tags: `${API_PREFIX}/tags`,
  summaries: `${API_PREFIX}/summaries`,
  skills: `${API_PREFIX}/skills`,
  settings: `${API_PREFIX}/settings`,
  sessionExtract: `${API_PREFIX}/sessions/:id/extract`,
  sessionBase: `${API_PREFIX}/sessions/:id/base`,
  sessionExclude: `${API_PREFIX}/sessions/:id/exclude`,
  excludedSessions: `${API_PREFIX}/excluded-sessions`,
} as const

export interface TagPatch {
  tag?: string
  confidence?: number
}

export interface SessionBasePatch {
  mode: HabitBaseMode
  tagIds?: string[]
}

export interface HabitsRouteDeps {
  loadProfile(): Promise<UserHabitProfile>
  extractSession(sessionId: string): Promise<{ ok: boolean; status?: string; error?: string }>
  setTagStatus(tagId: string, status: 'active' | 'disabled'): Promise<{ ok: boolean; error?: string }>
  deleteTag(tagId: string): Promise<{ ok: boolean; error?: string }>
  updateTag(tagId: string, patch: TagPatch): Promise<{ ok: boolean; error?: string }>
  getSessionBase(sessionId: string): Promise<{ ok: boolean; base?: SessionBaseChoice; error?: string }>
  setSessionBase(sessionId: string, patch: SessionBasePatch): Promise<{ ok: boolean; error?: string }>
  getSettings(): Promise<Partial<UserHabitsSettings>>
  updateSettings(patch: Partial<UserHabitsSettings>): Promise<{ ok: boolean; error?: string }>
  listSkills(): Promise<HabitSkill[]>
  approveSkill(skillId: string): Promise<{ ok: boolean; error?: string }>
  deleteSkill(skillId: string): Promise<{ ok: boolean; error?: string }>
  listExcludedSessions(): Promise<string[]>
  excludeSession(sessionId: string): Promise<{ ok: boolean; error?: string }>
  unexcludeSession(sessionId: string): Promise<{ ok: boolean; error?: string }>
  updateSummary(summaryId: string, content: string): Promise<{ ok: boolean; error?: string }>
}

function isLoopback(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
}

function writeJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8')
    })
    req.on('end', () => {
      try {
        resolve(body === '' ? {} : JSON.parse(body))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

async function handleApi(deps: HabitsRouteDeps, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!isLoopback(req)) {
    writeJson(res, 403, { error: 'forbidden: loopback-only' })
    return
  }

  const url = new URL(req.url ?? '/', 'http://localhost')
  const pathname = url.pathname

  if (req.method === 'GET' && pathname === ROUTES.health) {
    writeJson(res, 200, { ok: true })
    return
  }

  if (req.method === 'GET' && pathname === ROUTES.settings) {
    try {
      const settings = await deps.getSettings()
      writeJson(res, 200, { settings })
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  if (req.method === 'PUT' && pathname === ROUTES.settings) {
    try {
      const body = (await readJsonBody(req)) as Partial<UserHabitsSettings>
      const result = await deps.updateSettings(body)
      writeJson(res, result.ok ? 200 : 400, result)
    } catch (error) {
      writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  if (req.method === 'GET' && pathname === ROUTES.tags) {
    try {
      const profile = await deps.loadProfile()
      writeJson(res, 200, { tags: profile.tags })
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  if (req.method === 'GET' && pathname === ROUTES.summaries) {
    try {
      const profile = await deps.loadProfile()
      writeJson(res, 200, { summaries: profile.summaries })
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  const summaryMatch = /^\/api\/dsh-user-habits\/summaries\/([^/]+)$/.exec(pathname)
  if (summaryMatch && req.method === 'PUT') {
    const summaryId = decodeURIComponent(summaryMatch[1] ?? '')
    try {
      const body = (await readJsonBody(req)) as { content?: unknown }
      const content = typeof body.content === 'string' ? body.content : ''
      const result = await deps.updateSummary(summaryId, content)
      writeJson(res, result.ok ? 200 : 404, result)
    } catch (error) {
      writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  if (req.method === 'GET' && pathname === ROUTES.skills) {
    try {
      const skills = await deps.listSkills()
      writeJson(res, 200, { skills })
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  if (req.method === 'GET' && pathname === ROUTES.excludedSessions) {
    try {
      const excluded = await deps.listExcludedSessions()
      writeJson(res, 200, { excludedSessions: excluded })
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  const skillActionMatch = /^\/api\/dsh-user-habits\/skills\/([^/]+)\/(approve|delete)$/.exec(pathname)
  if (skillActionMatch && req.method === 'POST') {
    const skillId = decodeURIComponent(skillActionMatch[1] ?? '')
    const action = skillActionMatch[2]
    try {
      const result = action === 'approve'
        ? await deps.approveSkill(skillId)
        : await deps.deleteSkill(skillId)
      writeJson(res, result.ok ? 200 : 404, result)
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  const tagMatch = /^\/api\/dsh-user-habits\/tags\/([^/]+)$/.exec(pathname)
  if (tagMatch) {
    const tagId = decodeURIComponent(tagMatch[1] ?? '')
    if (req.method === 'PATCH') {
      try {
        const body = (await readJsonBody(req)) as TagPatch
        const result = await deps.updateTag(tagId, body)
        writeJson(res, result.ok ? 200 : 404, result)
      } catch (error) {
        writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (req.method === 'DELETE') {
      try {
        const result = await deps.deleteTag(tagId)
        writeJson(res, result.ok ? 200 : 404, result)
      } catch (error) {
        writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
  }

  const tagActionMatch = /^\/api\/dsh-user-habits\/tags\/([^/]+)\/(disable|enable)$/.exec(pathname)
  if (req.method === 'POST' && tagActionMatch) {
    const tagId = decodeURIComponent(tagActionMatch[1] ?? '')
    const status = tagActionMatch[2] === 'disable' ? 'disabled' : 'active'
    try {
      const result = await deps.setTagStatus(tagId, status)
      writeJson(res, result.ok ? 200 : 404, result)
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  const baseMatch = /^\/api\/dsh-user-habits\/sessions\/([^/]+)\/base$/.exec(pathname)
  if (baseMatch) {
    const sessionId = decodeURIComponent(baseMatch[1] ?? '')
    if (req.method === 'GET') {
      try {
        const result = await deps.getSessionBase(sessionId)
        writeJson(res, result.ok ? 200 : 404, result)
      } catch (error) {
        writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (req.method === 'POST') {
      try {
        const body = (await readJsonBody(req)) as SessionBasePatch
        const result = await deps.setSessionBase(sessionId, body)
        writeJson(res, result.ok ? 200 : 404, result)
      } catch (error) {
        writeJson(res, 400, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
  }

  const excludeMatch = /^\/api\/dsh-user-habits\/sessions\/([^/]+)\/exclude$/.exec(pathname)
  if (excludeMatch) {
    const sessionId = decodeURIComponent(excludeMatch[1] ?? '')
    if (req.method === 'POST') {
      try {
        const result = await deps.excludeSession(sessionId)
        writeJson(res, result.ok ? 200 : 404, result)
      } catch (error) {
        writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (req.method === 'DELETE') {
      try {
        const result = await deps.unexcludeSession(sessionId)
        writeJson(res, result.ok ? 200 : 404, result)
      } catch (error) {
        writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
  }

  const extractMatch = /^\/api\/dsh-user-habits\/sessions\/([^/]+)\/extract$/.exec(pathname)
  if (req.method === 'POST' && extractMatch) {
    const sessionId = decodeURIComponent(extractMatch[1] ?? '')
    try {
      const result = await deps.extractSession(sessionId)
      writeJson(res, result.ok ? 200 : 404, result)
    } catch (error) {
      writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) })
    }
    return
  }

  writeJson(res, 404, { error: `not found: ${req.method} ${pathname}` })
}

export function makeRoutes(deps: HabitsRouteDeps): WebRoute[] {
  return [
    {
      kind: 'prefix',
      path: API_PREFIX,
      handler: (req, res) => {
        void handleApi(deps, req, res)
      },
    },
  ]
}
