/**
 * /api/dsh-user-habits route family.
 *
 * M1 routes:
 * - GET  /api/dsh-user-habits/health
 * - GET  /api/dsh-user-habits/tags
 * - GET  /api/dsh-user-habits/summaries
 * - POST /api/dsh-user-habits/sessions/:id/extract
 *
 * Security: loopback-only by default. Later milestones can add the same
 * paired-device cookie allowance used by other dsh-web plugins.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import type { UserHabitProfile } from '../core/types.ts'

export const API_PREFIX = '/api/dsh-user-habits'

export const ROUTES = {
  health: `${API_PREFIX}/health`,
  tags: `${API_PREFIX}/tags`,
  summaries: `${API_PREFIX}/summaries`,
  sessionExtract: `${API_PREFIX}/sessions/:id/extract`,
} as const

export interface HabitsRouteDeps {
  loadProfile(): Promise<UserHabitProfile>
  extractSession(sessionId: string): Promise<{ ok: boolean; status?: string; error?: string }>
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

function handleApi(deps: HabitsRouteDeps, req: IncomingMessage, res: ServerResponse): void {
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

  if (req.method === 'GET' && pathname === ROUTES.tags) {
    void deps.loadProfile()
      .then((profile) => writeJson(res, 200, { tags: profile.tags }))
      .catch((error) => writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) }))
    return
  }

  if (req.method === 'GET' && pathname === ROUTES.summaries) {
    void deps.loadProfile()
      .then((profile) => writeJson(res, 200, { summaries: profile.summaries }))
      .catch((error) => writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) }))
    return
  }

  const extractMatch = /^\/api\/dsh-user-habits\/sessions\/([^/]+)\/extract$/.exec(pathname)
  if (req.method === 'POST' && extractMatch) {
    const sessionId = decodeURIComponent(extractMatch[1] ?? '')
    void deps.extractSession(sessionId)
      .then((result) => writeJson(res, result.ok ? 200 : 404, result))
      .catch((error) => writeJson(res, 500, { error: error instanceof Error ? error.message : String(error) }))
    return
  }

  writeJson(res, 404, { error: `not found: ${req.method} ${pathname}` })
}

export function makeRoutes(deps: HabitsRouteDeps): WebRoute[] {
  return [
    {
      kind: 'prefix',
      path: API_PREFIX,
      handler: (req, res) => handleApi(deps, req, res),
    },
  ]
}
