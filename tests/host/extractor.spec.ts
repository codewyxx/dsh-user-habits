import type { StreamChunk } from '@deepseek-ai/dsh-llm'
import type { Session } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { LlmExtractor, RuleBasedExtractor } from '../../src/host/extractor.ts'
import type { SessionHabitArchive } from '../../src/core/types.ts'

describe('RuleBasedExtractor', () => {
  it('creates a tag and summary per tool signal', async () => {
    const archive: SessionHabitArchive = {
      sessionId: 's1',
      projectId: 'p1',
      scene: 'coding',
      status: 'pending',
      lastActivityAt: '2026-01-01T00:00:00.000Z',
      signals: {
        languages: ['zh'],
        tools: ['bash', 'str_replace_editor'],
        fileTypes: ['.ts'],
        commandPatterns: ['pnpm test'],
      },
      tagsExtracted: [],
    }

    const extractor = new RuleBasedExtractor()
    const result = await extractor.extract({ session: {} as never, archive })

    expect(result.tags.map((tag) => tag.tag)).toEqual([
      '常用工具 bash',
      '常用工具 str_replace_editor',
    ])
    expect(result.summary).toContain('bash')
  })
})

describe('LlmExtractor', () => {
  it('parses LLM JSON output into tags and summary', async () => {
    const archive: SessionHabitArchive = {
      sessionId: 's1',
      projectId: 'p1',
      scene: 'coding',
      status: 'pending',
      lastActivityAt: '2026-01-01T00:00:00.000Z',
      signals: { languages: ['zh'], tools: [], fileTypes: [], commandPatterns: [] },
      tagsExtracted: [],
    }

    const chunks: StreamChunk[] = [
      { type: 'text-delta', index: 0, text: '{"tags": [{"level": "project", "scope": {"projectId": "p1", "scene": "coding"}, "tag": "使用 pnpm test", "confidence": 0.8}], "summary": "用户喜欢用 pnpm test 验证。"}' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]

    async function* stream(): AsyncIterable<StreamChunk> {
      for (const chunk of chunks) yield chunk
    }

    const session = {
      requestContext: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
      deriveMessages: () => [{ id: 'm1', role: 'user' as const, content: [{ type: 'text' as const, text: 'hi' }], source: { kind: 'user' as const } }],
    } as unknown as Session

    const extractor = new LlmExtractor(stream, new RuleBasedExtractor(), { warn: () => {} })
    const result = await extractor.extract({ session, archive })

    expect(result.tags).toHaveLength(1)
    expect(result.tags[0]?.tag).toBe('使用 pnpm test')
    expect(result.summary).toContain('pnpm test')
  })

  it('falls back to rules when the LLM stream fails', async () => {
    const archive: SessionHabitArchive = {
      sessionId: 's1',
      projectId: 'p1',
      scene: 'coding',
      status: 'pending',
      lastActivityAt: '2026-01-01T00:00:00.000Z',
      signals: { languages: [], tools: ['bash'], fileTypes: [], commandPatterns: [] },
      tagsExtracted: [],
    }

    async function* stream(): AsyncIterable<StreamChunk> {
      throw new Error('boom')
      yield { type: 'finish', reason: { kind: 'stop' } }
    }

    const session = {
      requestContext: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
      deriveMessages: () => [{ id: 'm1', role: 'user' as const, content: [{ type: 'text' as const, text: 'hi' }], source: { kind: 'user' as const } }],
    } as unknown as Session

    const extractor = new LlmExtractor(stream, new RuleBasedExtractor(), { warn: () => {} })
    const result = await extractor.extract({ session, archive })

    expect(result.tags.map((tag) => tag.tag)).toContain('常用工具 bash')
  })
})