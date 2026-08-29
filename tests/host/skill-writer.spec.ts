import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { removeSkillFile, userSkillsRoot, writeSkillFile } from '../../src/host/skill-writer.ts'
import type { HabitSkill } from '../../src/core/types.ts'

const tempDirs: string[] = []

const SKILL: HabitSkill = {
  id: 'dsh-web-code-review',
  scope: { projectId: 'p1', scene: 'coding' },
  title: 'dsh-web 代码审查流程',
  description: '适用于 dsh-web 项目的代码审查流程',
  content: '## 步骤\n1. 先查看变更文件\n2. 运行 pnpm typecheck',
  sourceSessions: ['s1'],
  status: 'enabled',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('skill-writer', () => {
  it('writes a SKILL.md under the user skills root', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-skills-'))
    tempDirs.push(dir)
    process.env.DSH_HOME = dir
    try {
      await writeSkillFile(SKILL)
      const content = await readFile(join(userSkillsRoot(), SKILL.id, 'SKILL.md'), 'utf8')
      expect(content).toContain(`name: ${SKILL.id}`)
      expect(content).toContain('dsh-web 代码审查流程')
    } finally {
      delete process.env.DSH_HOME
    }
  })

  it('removes an existing SKILL.md', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-skills-'))
    tempDirs.push(dir)
    process.env.DSH_HOME = dir
    try {
      await writeSkillFile(SKILL)
      const file = join(userSkillsRoot(), SKILL.id, 'SKILL.md')
      await removeSkillFile(SKILL.id)
      await expect(readFile(file, 'utf8')).rejects.toThrow()
    } finally {
      delete process.env.DSH_HOME
    }
  })
})
