/**
 * Browser-side client for the /api/dsh-user-habits host routes.
 */
import type { HabitBaseMode, HabitSkill, HabitSummary, HabitTag, SessionBaseChoice, UserHabitsSettings } from '../core/types.ts'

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

export async function getSessionBase(sessionId: string): Promise<SessionBaseChoice | undefined> {
  const body = await request<{ ok: boolean; base?: SessionBaseChoice }>(`/api/dsh-user-habits/sessions/${encodeURIComponent(sessionId)}/base`)
  return body.base
}

export async function setSessionBase(sessionId: string, mode: HabitBaseMode, tagIds?: string[]): Promise<void> {
  await request(`/api/dsh-user-habits/sessions/${encodeURIComponent(sessionId)}/base`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode, tagIds }),
  })
}

export async function getSettings(): Promise<Partial<UserHabitsSettings>> {
  const body = await request<{ settings: Partial<UserHabitsSettings> }>('/api/dsh-user-habits/settings')
  return body.settings
}

export async function updateSettings(patch: Partial<UserHabitsSettings>): Promise<void> {
  await request('/api/dsh-user-habits/settings', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  })
}

export async function listSkills(): Promise<HabitSkill[]> {
  const body = await request<{ skills: HabitSkill[] }>('/api/dsh-user-habits/skills')
  return body.skills
}

export async function approveSkill(skillId: string): Promise<void> {
  await request(`/api/dsh-user-habits/skills/${encodeURIComponent(skillId)}/approve`, {
    method: 'POST',
  })
}

export async function deleteSkill(skillId: string): Promise<void> {
  await request(`/api/dsh-user-habits/skills/${encodeURIComponent(skillId)}/delete`, {
    method: 'POST',
  })
}

export async function listExcludedSessions(): Promise<string[]> {
  const body = await request<{ excludedSessions: string[] }>('/api/dsh-user-habits/excluded-sessions')
  return body.excludedSessions
}

export async function excludeSession(sessionId: string): Promise<void> {
  await request(`/api/dsh-user-habits/sessions/${encodeURIComponent(sessionId)}/exclude`, {
    method: 'POST',
  })
}

export async function unexcludeSession(sessionId: string): Promise<void> {
  await request(`/api/dsh-user-habits/sessions/${encodeURIComponent(sessionId)}/exclude`, {
    method: 'DELETE',
  })
}

export async function updateSummary(summaryId: string, content: string): Promise<void> {
  await request(`/api/dsh-user-habits/summaries/${encodeURIComponent(summaryId)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content }),
  })
}
