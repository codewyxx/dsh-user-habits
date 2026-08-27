/**
 * New-session habit-base selector + per-session injection status.
 *
 * Mounts in the conversation input dock.
 *
 * Blank sessions:
 * - choose none / core / custom;
 * - custom mode shows a tag picker (active tags only).
 *
 * Active sessions:
 * - when a habit base is injected, show a small status row with a
 *   one-click "disable injection" action.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { HabitBaseMode, HabitTag } from '../core/types.ts'
import * as api from './habits-api.ts'
import { NS } from './locales.ts'

const styles: Record<string, CSSProperties> = {
  row: { display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', flexWrap: 'wrap' },
  label: { fontWeight: 500, marginRight: 4 },
  button: { padding: '2px 8px' },
  tagList: { display: 'flex', gap: 8, flexWrap: 'wrap', padding: '4px 0 0 8px' },
  tagItem: { display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 },
}

export type HabitBaseSelectorProps =
  PropsRuntime<'conversation.input.dock'>
  & PropsLocale<typeof NS>

export function HabitBaseSelector(props: HabitBaseSelectorProps): ReactNode {
  const { t, sessionId } = props
  const session = props.useSessions((snapshot) => (sessionId ? snapshot.byId[sessionId] : undefined))
  const [mode, setMode] = useState<HabitBaseMode>('none')
  const [tags, setTags] = useState<HabitTag[]>([])
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!sessionId) return
    let cancelled = false
    void Promise.all([api.getSessionBase(sessionId), api.listTags()])
      .then(([base, allTags]) => {
        if (cancelled) return
        const activeTags = allTags.filter((tag) => tag.status === 'active')
        setTags(activeTags)
        if (base) {
          setMode(base.mode)
          setSelectedTagIds(base.tagIds ?? [])
        }
      })
      .catch(() => {
        // Keep defaults when the host is not reachable yet.
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  if (!session || !loaded) return null

  const choose = (next: HabitBaseMode): void => {
    setMode(next)
    if (sessionId) {
      void api.setSessionBase(sessionId, next, next === 'custom' ? selectedTagIds : undefined)
    }
  }

  const toggleTag = (tagId: string): void => {
    const next = selectedTagIds.includes(tagId)
      ? selectedTagIds.filter((id) => id !== tagId)
      : [...selectedTagIds, tagId]
    setSelectedTagIds(next)
    if (sessionId && mode === 'custom') {
      void api.setSessionBase(sessionId, 'custom', next)
    }
  }

  // Active sessions: show injection status only.
  if (!session.blank) {
    if (mode === 'none') return null
    return (
      <div style={styles.row} data-dsh-plugin="dsh-user-habits">
        <span style={styles.label}>{t('selector.injected')}</span>
        <button type="button" style={styles.button} onClick={() => choose('none')}>
          {t('selector.disableInjection')}
        </button>
      </div>
    )
  }

  // Blank sessions: show the full selector.
  return (
    <div style={styles.row} data-dsh-plugin="dsh-user-habits">
      <span style={styles.label}>{t('selector.label')}</span>
      <button type="button" style={styles.button} disabled={mode === 'none'} onClick={() => choose('none')}>
        {t('selector.none')}
      </button>
      <button type="button" style={styles.button} disabled={mode === 'core'} onClick={() => choose('core')}>
        {t('selector.core')}
      </button>
      <button type="button" style={styles.button} disabled={mode === 'custom'} onClick={() => choose('custom')}>
        {t('selector.custom')}
      </button>

      {mode === 'custom' ? (
        <div style={styles.tagList}>
          <span>{t('selector.customHint')}</span>
          {tags.length === 0 ? <span>{t('selector.emptyTags')}</span> : null}
          {tags.map((tag) => (
            <label key={tag.id} style={styles.tagItem}>
              <input
                type="checkbox"
                checked={selectedTagIds.includes(tag.id)}
                onChange={() => toggleTag(tag.id)}
              />
              {tag.tag}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}
