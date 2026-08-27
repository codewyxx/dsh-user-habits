/**
 * Browser-side client for the /api/dsh-user-habits host routes.
 */
import type { HabitSummary, HabitTag } from '../core/types.ts'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? `${path} failed: ${response.status}`)
  }
  return (await response.json()) as T
}

export async function listTags(): Promise<HabitTag[]> {
  const body = await request<{ tags: HabitTag[] }>('/api/dsh-user-habits/tags')
  return body.tags
}

export async function listSummaries(): Promise<HabitSummary[]> {
  const body = await request<{ summaries: HabitSummary[] }>('/api/dsh-user-habits/summaries')
  return body.summaries
}

export async function setTagStatus(tagId: string, status: 'active' | 'disabled'): Promise<void> {
  await request(`/api/dsh-user-habits/tags/${encodeURIComponent(tagId)}/${status === 'disabled' ? 'disable' : 'enable'}`, {
    method: 'POST',
  })
}

export async function deleteTag(tagId: string): Promise<void> {
  await request(`/api/dsh-user-habits/tags/${encodeURIComponent(tagId)}`, {
    method: 'DELETE',
  })
}

export async function updateTag(tagId: string, patch: { tag?: string; confidence?: number }): Promise<void> {
  await request(`/api/dsh-user-habits/tags/${encodeURIComponent(tagId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  })
}

export async function extractSession(sessionId: string): Promise<void> {
  await request(`/api/dsh-user-habits/sessions/${encodeURIComponent(sessionId)}/extract`, {
    method: 'POST',
  })
}
