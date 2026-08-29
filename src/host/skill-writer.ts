/**
 * Skill file writer.
 *
 * When a user approves a generated Skill, this module materializes it as a real
 * SKILL.md under `$DSH_HOME/skills/<skill-id>/SKILL.md`, so DSH's filesystem
 * skill provider can load it and the model can invoke it on demand.
 */
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { HabitSkill } from '../core/types.ts'

export function userSkillsRoot(): string {
  const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  return join(dshHome, 'skills')
}

export function skillDirectory(skillId: string): string {
  return join(userSkillsRoot(), skillId)
}

export function renderSkillMarkdown(skill: HabitSkill): string {
  return [
    '---',
    `name: ${skill.id}`,
    `description: ${skill.description}`,
    '---',
    '',
    `# ${skill.title}`,
    '',
    skill.content,
    '',
  ].join('\n')
}

export async function writeSkillFile(skill: HabitSkill): Promise<void> {
  const dir = skillDirectory(skill.id)
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'SKILL.md'), renderSkillMarkdown(skill), 'utf8')
}

export async function removeSkillFile(skillId: string): Promise<void> {
  try {
    await unlink(join(skillDirectory(skillId), 'SKILL.md'))
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== 'ENOENT') throw error
  }
}
