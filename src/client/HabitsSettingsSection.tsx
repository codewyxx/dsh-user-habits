/**
 * First-level settings section for dsh-user-habits.
 *
 * Shows habit tags and preference summaries, and lets the user enable/disable
 * or delete tags. Data is read from the host `/api/dsh-user-habits/*` routes.
 *
 * M1 uses inline styles so the client bundle stays self-contained without a
 * separate CSS artifact; a themed CSS module can replace this later.
 */
import type { CSSProperties, ReactNode } from 'react'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { HabitSummary, HabitTag } from '../core/types.ts'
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
  tagRow: { display: 'flex', alignItems: 'center', gap: 8, padding: 8, border: '1px solid rgba(128,128,128,0.3)', borderRadius: 8 },
  tagText: { fontWeight: 500 },
  tagMeta: { opacity: 0.7, fontSize: 12 },
  actions: { marginLeft: 'auto', display: 'flex', gap: 6 },
  summaryRow: { padding: 8, border: '1px solid rgba(128,128,128,0.2)', borderRadius: 8 },
}

export interface HabitsSettingsState {
  loading: boolean
  error?: string
  tags: HabitTag[]
  summaries: HabitSummary[]
}

export interface HabitsSettingsFace {
  hooks: {
    habitsSettings: SnapshotStore<HabitsSettingsState>
  }
  refresh(): Promise<void>
  setTagStatus(tagId: string, status: 'active' | 'disabled'): Promise<void>
  deleteTag(tagId: string): Promise<void>
}

export class HabitsSettingsController {
  private readonly store = createSnapshotStore<HabitsSettingsState>({
    loading: true,
    tags: [],
    summaries: [],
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
      const [tags, summaries] = await Promise.all([api.listTags(), api.listSummaries()])
      this.store.set({ loading: false, tags, summaries })
    } catch (error) {
      this.store.set({
        loading: false,
        tags: [],
        summaries: [],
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

  inject(): HabitsSettingsFace {
    return {
      hooks: { habitsSettings: this.store },
      refresh: () => this.refresh(),
      setTagStatus: (tagId, status) => this.setTagStatus(tagId, status),
      deleteTag: (tagId) => this.deleteTag(tagId),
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

  return (
    <div style={styles.section} data-dsh-plugin="dsh-user-habits">
      <h2 style={styles.heading}>{t('settings.title')}</h2>
      <p style={styles.lede}>{t('settings.description')}</p>

      <button type="button" style={styles.refresh} onClick={() => { void props.refresh() }}>
        {t('settings.refresh')}
      </button>

      {state.error ? <p style={styles.error}>{t('settings.error')}: {state.error}</p> : null}
      {state.loading ? <p>{t('settings.loading')}</p> : null}

      <section>
        <h3 style={styles.subheading}>{t('settings.tags')}</h3>
        {!state.loading && state.tags.length === 0 ? <p>{t('settings.empty')}</p> : null}
        <ul style={styles.list}>
          {state.tags.map((tag) => (
            <li key={tag.id} style={styles.tagRow} data-status={tag.status}>
              <span style={styles.tagText}>{tag.tag}</span>
              <span style={styles.tagMeta}>
                {tag.level} · {Math.round(tag.confidence * 100)}% · ×{tag.occurrences}
              </span>
              <span style={styles.actions}>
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
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 style={styles.subheading}>{t('settings.summaries')}</h3>
        <ul style={styles.list}>
          {state.summaries.map((summary) => (
            <li key={summary.id} style={styles.summaryRow}>
              <p>{summary.content}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
