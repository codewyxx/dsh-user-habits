/**
 * Habit extraction orchestration (host side).
 *
 * M1 ships a rule-based extractor; M2 adds an LLM-backed extractor that reads
 * the session's derived messages and asks the session's own provider/model to
 * produce structured tags + a preference summary. When the LLM path is not
 * available or fails, it falls back to the rule-based extractor.
 */
import type { GenerateOptions, Message, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { Session } from '@deepseek-ai/dsh-session'
import { clampConfidence } from '../core/confidence.ts'
import { normalizeExtractionResult } from '../core/normalize.ts'
import type { ExtractionResult, ExtractedTagInput, SessionHabitArchive } from '../core/types.ts'

export interface ExtractionInput {
  session: Session
  archive: SessionHabitArchive
}

export interface HabitExtractor {
  extract(input: ExtractionInput): Promise<ExtractionResult>
}

const EXTRACTION_TRANSCRIPT_MAX_CHARS = 8000

const EXTRACTION_SYSTEM_PROMPT = `You are a behavior-analysis assistant for DeepSeek Harness.
Read the conversation transcript and extract the user's stable, reusable behavior habits.

Return ONLY a JSON object with this exact shape:
{
  "tags": [
    {
      "level": "user" | "project" | "scene",
      "scope": { "projectId": string | null, "scene": "coding" | "writing" | "data" | "ops" | "general" | null },
      "tag": "short Chinese or English habit description",
      "confidence": 0.0
    }
  ],
  "summary": "one short paragraph describing the user's preferences"
}

Rules:
- Tags must describe reusable user preferences/workflows, not one-off actions or framework events.
- Do NOT output tags like "常用工具 call", "call", "result", "start", "end", "tool".
- Prefer concrete phrases, e.g. "偏好中文回复", "使用 pnpm test 验证", "写代码前先写测试".
- Confidence must be between 0 and 1.
- Do not invent facts not supported by the transcript.
- Do not include secrets, keys, or personal data in tags or summary.
`

function extractJson(text: string): unknown {
  const trimmed = text.trim()
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(trimmed)
  const candidate = fenced ? fenced[1] : trimmed
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end === -1) throw new Error('LLM extraction did not return a JSON object')
  return JSON.parse(candidate.slice(start, end + 1))
}

function normalizeResult(value: unknown): ExtractionResult {
  if (typeof value !== 'object' || value === null) throw new Error('LLM extraction returned a non-object')
  const record = value as Record<string, unknown>
  const tags: ExtractedTagInput[] = []
  if (Array.isArray(record.tags)) {
    for (const item of record.tags) {
      if (typeof item !== 'object' || item === null) continue
      const tagRecord = item as Record<string, unknown>
      const level = tagRecord.level === 'project' || tagRecord.level === 'scene' ? tagRecord.level : 'user'
      const scopeRecord = (typeof tagRecord.scope === 'object' && tagRecord.scope !== null)
        ? tagRecord.scope as Record<string, unknown>
        : {}
      const scene = scopeRecord.scene === 'coding' || scopeRecord.scene === 'writing' || scopeRecord.scene === 'data' || scopeRecord.scene === 'ops'
        ? scopeRecord.scene
        : scopeRecord.scene === 'general' ? 'general' : null
      const tag = typeof tagRecord.tag === 'string' ? tagRecord.tag.trim() : ''
      const confidence = typeof tagRecord.confidence === 'number' ? tagRecord.confidence : 0.5
      if (tag === '') continue
      tags.push({
        level,
        scope: {
          projectId: typeof scopeRecord.projectId === 'string' ? scopeRecord.projectId : null,
          scene,
        },
        tag,
        confidence: clampConfidence(confidence),
      })
    }
  }
  const summary = typeof record.summary === 'string' ? record.summary.trim() : undefined
  return { tags, summary }
}

/**
 * Rule-based MVP extractor.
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

    return normalizeExtractionResult({ tags, summary })
  }
}

/**
 * LLM-backed extractor with rule-based fallback.
 */
export class LlmExtractor implements HabitExtractor {
  constructor(
    private readonly stream: (options: GenerateOptions) => AsyncIterable<StreamChunk>,
    private readonly fallback: HabitExtractor = new RuleBasedExtractor(),
    private readonly logger?: { warn(message: string): void },
  ) {}

  async extract(input: ExtractionInput): Promise<ExtractionResult> {
    const requestContext = input.session.requestContext()
    const derived = input.session.deriveMessages().slice(-30)
    if (!requestContext || derived.length === 0) {
      return this.fallback.extract(input)
    }

    const transcript = derived.map((message) => {
      const text = message.content
        .filter((block): block is { type: 'text'; text: string } => block.type === 'text')
        .map((block) => block.text)
        .join(' ')
      return `${message.role}: ${text}`
    }).join('\n').slice(0, EXTRACTION_TRANSCRIPT_MAX_CHARS)

    const userMessage = {
      id: 'dsh-user-habits-extraction-message',
      role: 'user',
      content: [{ type: 'text', text: transcript }],
      source: { kind: 'user' },
    } as unknown as Message

    let text = ''
    let sawTextDelta = false
    try {
      for await (const chunk of this.stream({
        provider: requestContext.provider,
        model: requestContext.model,
        system: EXTRACTION_SYSTEM_PROMPT,
        messages: [userMessage],
        temperature: 0.2,
        maxTokens: 1000,
      })) {
        if (chunk.type === 'text-delta') {
            text += chunk.text
            sawTextDelta = true
          }
          if (chunk.type === 'block-end' && chunk.block.type === 'text' && !sawTextDelta) text += chunk.block.text
        if (chunk.type === 'finish' && chunk.reason.kind === 'error') {
          throw new Error(`LLM extraction finished with error: ${chunk.reason.failure.message}`)
        }
      }
      const parsed = extractJson(text)
      return normalizeExtractionResult(normalizeResult(parsed))
    } catch (error) {
      this.logger?.warn(`[user-habits] LLM extraction failed, falling back to rules: ${error instanceof Error ? error.message : String(error)}; response: ${text.length > 500 ? text.slice(0, 500) + '...' : text}`)
      return this.fallback.extract(input)
    }
  }
}