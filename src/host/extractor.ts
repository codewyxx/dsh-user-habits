/**
 * Habit extraction orchestration (host side).
 *
 * M1 ships a rule-based extractor that turns collected signals into simple
 * tags/summary. This keeps the core loop testable before an LLM extractor is
 * wired in. The interface is the seam where an LLM-backed extractor will slot
 * in later.
 */
import type { Session } from '@deepseek-ai/dsh-session'
import type { ExtractionResult, ExtractedTagInput, SessionHabitArchive } from '../core/types.ts'

export interface ExtractionInput {
  session: Session
  archive: SessionHabitArchive
}

export interface HabitExtractor {
  extract(input: ExtractionInput): Promise<ExtractionResult>
}

/**
 * Rule-based MVP extractor.
 *
 * TODO(M2): replace/augment with an LLM extractor that reads session events and
 * produces user/project/scene tags plus a preference summary.
 */
export class RuleBasedExtractor implements HabitExtractor {
  async extract(input: ExtractionInput): Promise<ExtractionResult> {
    const { archive } = input
    const tags: ExtractedTagInput[] = []

    for (const tool of archive.signals.tools) {
      tags.push({
        level: 'scene',
        scope: { projectId: archive.projectId ?? null, scene: 'general' },
        tag: `常用工具 ${tool}`,
        confidence: 0.5,
      })
    }

    const summary = tags.length > 0
      ? `本会话常用工具：${archive.signals.tools.join('、')}。`
      : undefined

    return { tags, summary }
  }
}
