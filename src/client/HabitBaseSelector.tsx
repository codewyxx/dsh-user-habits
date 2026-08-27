/**
 * New-session habit-base selector.
 *
 * Mounts in the conversation input dock and only renders for blank sessions.
 * The user can choose "none", "core", or "custom" (custom currently behaves
 * like core until a tag picker is added). The choice is persisted per session
 * through the host API and used by the host system-prompt section to inject a
 * short preference summary.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { HabitBaseMode } from '../core/types.ts'
import * as api from './habits-api.ts'
import { NS } from './locales.ts'

const styles: Record<string, CSSProperties> = {
  row: { display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px' },
  label: { fontWeight: 500, marginRight: 4 },
  button: { padding: '2px 8px' },
}

export type HabitBaseSelectorProps =
  PropsRuntime<'conversation.input.dock'>
  & PropsLocale<typeof NS>

export function HabitBaseSelector(props: HabitBaseSelectorProps): ReactNode {
  const { t, sessionId } = props
  const session = props.useSessions((snapshot) => (sessionId ? snapshot.byId[sessionId] : undefined))
  const [mode, setMode] = useState<HabitBaseMode>('none')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!sessionId) return
    let cancelled = false
    api.getSessionBase(sessionId)
      .then((base) => {
        if (!cancelled && base) setMode(base.mode)
      })
      .catch(() => {
        // Keep the default 'none' when no base has been saved yet.
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  if (!session?.blank || !loaded) return null

  const choose = (next: HabitBaseMode): void => {
    setMode(next)
    if (sessionId) {
      void api.setSessionBase(sessionId, next)
    }
  }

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
    </div>
  )
}
