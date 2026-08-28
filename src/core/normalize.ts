/**
 * Tag normalization and noise filtering.
 *
 * LLM extraction can produce noisy, duplicate, or framework-level labels.
 * This module keeps only reusable user-behavior tags and merges near-duplicates.
 */
import type { ExtractionResult, ExtractedTagInput } from './types.ts'

const NOISE_PATTERNS = [
  /^call$/i,
  /^result$/i,
  /^tool$/i,
  /^start$/i,
  /^end$/i,
  /^完成$/,
  /^结束$/,
  /^常用工具\s+(call|result|start|end)$/i,
]

export function normalizeTagText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[，。,.！!？?；;：:]/g, '')
    .toLowerCase()
}

export function isNoiseTag(tag: string): boolean {
  const normalized = normalizeTagText(tag)
  return NOISE_PATTERNS.some((pattern) => pattern.test(normalized))
}

function sameScope(a: ExtractedTagInput['scope'], b: ExtractedTagInput['scope']): boolean {
  return a.projectId === b.projectId && a.scene === b.scene
}

/**
 * Remove noisy tags and merge duplicates that share the same level, scope, and
 * normalized text. For duplicates, keep the highest-confidence entry.
 */
export function normalizeExtractionResult(result: ExtractionResult): ExtractionResult {
  const filtered = result.tags.filter((tag) => !isNoiseTag(tag.tag))
  const merged: ExtractedTagInput[] = []

  for (const tag of filtered) {
    const index = merged.findIndex((existing) => {
      return existing.level === tag.level && sameScope(existing.scope, tag.scope) && normalizeTagText(existing.tag) === normalizeTagText(tag.tag)
    })
    if (index === -1) {
      merged.push(tag)
    } else if (tag.confidence > merged[index]!.confidence) {
      merged[index] = tag
    }
  }

  return { tags: merged, summary: result.summary }
}