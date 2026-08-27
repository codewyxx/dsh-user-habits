/**
 * Injection payload formatting.
 *
 * The PRD requires that a new session receives a short "preference summary"
 * plus at most a few core tags, never a full tag list or raw conversation.
 */
import type { HabitSummary, HabitTag } from './types.ts'

export interface InjectionOptions {
  coreTagLimit?: number
  includeDisclaimer?: boolean
}

const DEFAULT_DISCLAIMER = '（以上内容仅供参考，可随时关闭）'

/** Estimate tokens using a conservative ~4 chars/token heuristic. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

/** Select the most relevant active summary for a scope (MVP: first active). */
export function pickSummary(
  summaries: readonly HabitSummary[],
  _scope?: { projectId?: string | null; scene?: string | null },
): HabitSummary | null {
  const active = summaries.filter((summary) => summary.status === 'active')
  return active[0] ?? null
}

/** Format the injection payload as a compact user-preference block. */
export function formatInjection(
  summary: HabitSummary | null,
  tags: readonly HabitTag[],
  options: InjectionOptions = {},
): string {
  const limit = options.coreTagLimit ?? 5
  const parts: string[] = []

  if (summary) {
    parts.push('[用户偏好摘要]')
    parts.push(summary.content)
  }

  const coreTags = tags
    .filter((tag) => tag.status === 'active')
    .slice(0, limit)

  if (coreTags.length > 0) {
    if (parts.length > 0) parts.push('')
    parts.push('（以下为本次注入的核心标签）')
    for (const tag of coreTags) {
      parts.push(`- ${tag.tag}`)
    }
  }

  if (options.includeDisclaimer !== false) {
    parts.push('')
    parts.push(DEFAULT_DISCLAIMER)
  }

  return parts.join('\n')
}
