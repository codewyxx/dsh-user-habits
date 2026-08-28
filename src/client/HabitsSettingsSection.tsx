/**
 * First-level settings section for dsh-user-habits.
 *
 * Shows habit tags, preference summaries, skill drafts, and plugin settings.
 * Supports:
 * - enable / disable / delete tags;
 * - inline edit of tag text and confidence;
 * - approve / delete skill drafts;
 * - session exclusion;
 * - editing summaries;
 * - editing decayDays / decayFactor.
 */
import { useState, type CSSProperties, type ReactNode } from 'react'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { HabitSkill, HabitSummary, HabitTag, UserHabitsSettings } from '../core/types.ts'
import * as api from './habits-api.ts'
import { NS, type DshUserHabitsKey } from './locales.ts'

const styles: Record<string, CSSProperties> = {
  section: { display: 'flex', flexDirection: 'column', gap: 12, padding: 16 },
  heading: { margin: 0, fontSize: 18 },
  lede: { margin: 0, opacity: 0.8 },
  refresh: { alignSelf: 'flex-start' },
  error: { color: '#d33' },
  subheading: { margin: '8px 0 4px', fontSize: 14 },
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 },
  tagRow: { display: 'flex', alignItems: 'center', gap: 8, padding: 8, border: '1px solid rgba(128,128,128,0.3)', borderRadius: 8, flexWrap: 'wrap' },
  tagText: { fontWeight: 500 },
  tagMeta: { opacity: 0.7, fontSize: 12 },
  actions: { marginLeft: 'auto', display: 'flex', gap: 6 },
  summaryRow: { padding: 8, border: '1px solid rgba(128,128,128,0.2)', borderRadius: 8 },
  editForm: { display: 'flex', gap: 6, alignItems: 'center', flexBasis: '100%' },
  input: { width: 180 },
  numberInput: { width: 70 },
  settingsGrid: { display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 8, maxWidth: 420 },
}

export interface HabitsSettingsState {
  loading: boolean
  error?: string
  tags: HabitTag[]
  summaries: HabitSummary[]
  skills: HabitSkill[]
  excludedSessions: string[]
  settings: Partial<UserHabitsSettings>
}

export interface HabitsSettingsFace {
  hooks: {
    habitsSettings: SnapshotStore<HabitsSettingsState>
  }
  refresh(): Promise<void>
  setTagStatus(tagId: string, status: 'active' | 'disabled'): Promise<void>
  deleteTag(tagId: string): Promise<void>
  updateTag(tagId: string, patch: { tag?: string; confidence?: number }): Promise<void>
  saveSettings(patch: Partial<UserHabitsSettings>): Promise<void>
  approveSkill(skillId: string): Promise<void>
  deleteSkill(skillId: string): Promise<void>
  excludeSession(sessionId: string): Promise<void>
  unexcludeSession(sessionId: string): Promise<void>
  updateSummary(summaryId: string, content: string): Promise<void>
  extractSession(sessionId: string): Promise<void>
}

export class HabitsSettingsController {
  private readonly store = createSnapshotStore<HabitsSettingsState>({
    loading: true,
    tags: [],
    summaries: [],
    skills: [],
    excludedSessions: [],
    settings: {},
  })

  constructor() {
    void this.refresh()
  }

  async refresh(): Promise<void> {
    this.store.update((draft) => {
      draft.loading = true
      draft.error = undefined
    })
    try {
      const [tags, summaries, skills, excludedSessions, settings] = await Promise.all([
        api.listTags(),
        api.listSummaries(),
        api.listSkills(),
        api.listExcludedSessions(),
        api.getSettings(),
      ])
      this.store.set({ loading: false, tags, summaries, skills, excludedSessions, settings })
    } catch (error) {
      this.store.set({
        loading: false,
        tags: [],
        summaries: [],
        skills: [],
        excludedSessions: [],
        settings: {},
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  async setTagStatus(tagId: string, status: 'active' | 'disabled'): Promise<void> {
    await api.setTagStatus(tagId, status)
    await this.refresh()
  }

  async deleteTag(tagId: string): Promise<void> {
    await api.deleteTag(tagId)
    await this.refresh()
  }

  async updateTag(tagId: string, patch: { tag?: string; confidence?: number }): Promise<void> {
    await api.updateTag(tagId, patch)
    await this.refresh()
  }

  async saveSettings(patch: Partial<UserHabitsSettings>): Promise<void> {
    await api.updateSettings(patch)
    await this.refresh()
  }

  async approveSkill(skillId: string): Promise<void> {
    await api.approveSkill(skillId)
    await this.refresh()
  }

  async deleteSkill(skillId: string): Promise<void> {
    await api.deleteSkill(skillId)
    await this.refresh()
  }

  async excludeSession(sessionId: string): Promise<void> {
    await api.excludeSession(sessionId)
    await this.refresh()
  }

  async unexcludeSession(sessionId: string): Promise<void> {
    await api.unexcludeSession(sessionId)
    await this.refresh()
  }

  async updateSummary(summaryId: string, content: string): Promise<void> {
    await api.updateSummary(summaryId, content)
    await this.refresh()
  }

  async extractSession(sessionId: string): Promise<void> {
    await api.extractSession(sessionId)
    await this.refresh()
  }

  inject(): HabitsSettingsFace {
    return {
      hooks: { habitsSettings: this.store },
      refresh: () => this.refresh(),
      setTagStatus: (tagId, status) => this.setTagStatus(tagId, status),
      deleteTag: (tagId) => this.deleteTag(tagId),
      updateTag: (tagId, patch) => this.updateTag(tagId, patch),
      saveSettings: (patch) => this.saveSettings(patch),
      approveSkill: (skillId) => this.approveSkill(skillId),
      deleteSkill: (skillId) => this.deleteSkill(skillId),
      excludeSession: (sessionId) => this.excludeSession(sessionId),
      unexcludeSession: (sessionId) => this.unexcludeSession(sessionId),
      updateSummary: (summaryId, content) => this.updateSummary(summaryId, content),
      extractSession: (sessionId) => this.extractSession(sessionId),
    }
  }

  dispose(): void {
    // createSnapshotStore has no explicit dispose in this SDK surface.
  }
}

export type HabitsSettingsSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<typeof NS>
  & InjectFace<HabitsSettingsFace>

export function HabitsSettingsSection(props: HabitsSettingsSectionProps): ReactNode {
  const { t } = props
  const state = props.useHabitsSettings((snapshot) => snapshot)
  const currentSessionId = props.useSessions((snapshot) => snapshot.current)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTag, setEditTag] = useState('')
  const [editConfidence, setEditConfidence] = useState('')
  const [decayDays, setDecayDays] = useState('30')
  const [decayFactor, setDecayFactor] = useState('0.5')
  const [excludeInput, setExcludeInput] = useState('')
  const [editingSummaryId, setEditingSummaryId] = useState<string | null>(null)
  const [editSummaryContent, setEditSummaryContent] = useState('')

  const startEdit = (tag: HabitTag): void => {
    setEditingId(tag.id)
    setEditTag(tag.tag)
    setEditConfidence(String(Math.round(tag.confidence * 100) / 100))
  }

  const saveEdit = (tagId: string): void => {
    const confidence = Number(editConfidence)
    void props.updateTag(tagId, {
      tag: editTag.trim() === '' ? undefined : editTag.trim(),
      confidence: Number.isFinite(confidence) ? confidence : undefined,
    })
    setEditingId(null)
  }

  const startEditSummary = (summary: HabitSummary): void => {
    setEditingSummaryId(summary.id)
    setEditSummaryContent(summary.content)
  }

  const saveSummary = (summaryId: string): void => {
    void props.updateSummary(summaryId, editSummaryContent)
    setEditingSummaryId(null)
  }

  const saveSettings = (): void => {
    const days = Number(decayDays)
    const factor = Number(decayFactor)
    void props.saveSettings({
      decayDays: Number.isFinite(days) ? days : undefined,
      decayFactor: Number.isFinite(factor) ? factor : undefined,
    })
  }

  return (
    <div style={styles.section} data-dsh-plugin="dsh-user-habits">
      <h2 style={styles.heading}>{t('settings.title')}</h2>
      <p style={styles.lede}>{t('settings.description')}</p>

      <button type="button" style={styles.refresh} onClick={() => { void props.refresh() }}>
        {t('settings.refresh')}
      </button>

      {currentSessionId ? (
        <button type="button" style={styles.refresh} onClick={() => { void props.extractSession(currentSessionId) }}>
          提取当前会话
        </button>
      ) : null}

      {state.error ? <p style={styles.error}>{t('settings.error')}: {state.error}</p> : null}
      {state.loading ? <p>{t('settings.loading')}</p> : null}

      <section>
        <h3 style={styles.subheading}>{t('settings.tags')}</h3>
        {!state.loading && state.tags.length === 0 ? <p>{t('settings.empty')}</p> : null}
        <ul style={styles.list}>
          {state.tags.map((tag) => (
            <li key={tag.id} style={styles.tagRow} data-status={tag.status}>
              {editingId === tag.id ? (
                <div style={styles.editForm}>
                  <input style={styles.input} value={editTag} onChange={(event) => setEditTag(event.target.value)} />
                  <input style={styles.numberInput} value={editConfidence} onChange={(event) => setEditConfidence(event.target.value)} />
                  <button type="button" onClick={() => saveEdit(tag.id)}>{t('settings.save')}</button>
                  <button type="button" onClick={() => setEditingId(null)}>{t('settings.cancel')}</button>
                </div>
              ) : (
                <>
                  <span style={styles.tagText}>{tag.tag}</span>
                  <span style={styles.tagMeta}>
                    {tag.level} · {Math.round(tag.confidence * 100)}% · ×{tag.occurrences}
                  </span>
                  <span style={styles.actions}>
                    <button type="button" onClick={() => startEdit(tag)}>{t('settings.edit')}</button>
                    {tag.status === 'disabled' ? (
                      <button type="button" onClick={() => { void props.setTagStatus(tag.id, 'active') }}>
                        {t('settings.enable')}
                      </button>
                    ) : (
                      <button type="button" onClick={() => { void props.setTagStatus(tag.id, 'disabled') }}>
                        {t('settings.disable')}
                      </button>
                    )}
                    <button type="button" onClick={() => { void props.deleteTag(tag.id) }}>
                      {t('settings.delete')}
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 style={styles.subheading}>{t('settings.summaries')}</h3>
        <ul style={styles.list}>
          {state.summaries.map((summary) => (
            <li key={summary.id} style={styles.summaryRow}>
              {editingSummaryId === summary.id ? (
                <div style={styles.editForm}>
                  <textarea
                    style={styles.input}
                    value={editSummaryContent}
                    onChange={(event) => setEditSummaryContent(event.target.value)}
                  />
                  <button type="button" onClick={() => saveSummary(summary.id)}>保存</button>
                  <button type="button" onClick={() => setEditingSummaryId(null)}>取消</button>
                </div>
              ) : (
                <>
                  <p>{summary.content}</p>
                  <button type="button" onClick={() => startEditSummary(summary)}>编辑</button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 style={styles.subheading}>Skill 草稿</h3>
        {!state.loading && state.skills.length === 0 ? <p>暂无 Skill 草稿</p> : null}
        <ul style={styles.list}>
          {state.skills.map((skill) => (
            <li key={skill.id} style={styles.summaryRow}>
              <p><strong>{skill.title}</strong> · {skill.status}</p>
              <p>{skill.description}</p>
              <span style={styles.actions}>
                {skill.status !== 'enabled' ? (
                  <button type="button" onClick={() => { void props.approveSkill(skill.id) }}>启用</button>
                ) : null}
                <button type="button" onClick={() => { void props.deleteSkill(skill.id) }}>删除</button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 style={styles.subheading}>豁免会话</h3>
        <div style={styles.settingsGrid}>
          <input
            style={styles.input}
            placeholder="session id"
            value={excludeInput}
            onChange={(event) => setExcludeInput(event.target.value)}
          />
          <button
            type="button"
            onClick={() => {
              if (excludeInput.trim() !== '') {
                void props.excludeSession(excludeInput.trim())
                setExcludeInput('')
              }
            }}
          >
            添加豁免
          </button>
        </div>
        <ul style={styles.list}>
          {state.excludedSessions.map((sessionId) => (
            <li key={sessionId} style={styles.summaryRow}>
              <span>{sessionId}</span>
              <button type="button" onClick={() => { void props.unexcludeSession(sessionId) }}>移除</button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 style={styles.subheading}>{t('settings.decayTitle')}</h3>
        <div style={styles.settingsGrid}>
          <label>{t('settings.decayDays')}</label>
          <input
            type="number"
            style={styles.numberInput}
            value={decayDays}
            onChange={(event) => setDecayDays(event.target.value)}
          />
          <label>{t('settings.decayFactor')}</label>
          <input
            type="number"
            step="0.1"
            style={styles.numberInput}
            value={decayFactor}
            onChange={(event) => setDecayFactor(event.target.value)}
          />
        </div>
        <button type="button" onClick={saveSettings}>{t('settings.saveSettings')}</button>
      </section>
    </div>
  )
}