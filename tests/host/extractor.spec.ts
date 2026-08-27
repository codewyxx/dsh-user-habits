import { describe, expect, it } from 'vitest'
import { RuleBasedExtractor } from '../../src/host/extractor.ts'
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
