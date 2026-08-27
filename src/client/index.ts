/**
 * dsh-user-habits — browser half.
 *
 * Runs in the Web GUI. Registers the "用户习惯基底" first-level settings
 * section, which lets the user view/manage extracted habit tags and preference
 * summaries.
 *
 * Future work:
 * - new-session base selector (none / core / custom);
 * - per-session injection indicator with one-click disable.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import { HabitBaseSelector } from './HabitBaseSelector.tsx'
import { HabitsSettingsController, HabitsSettingsSection } from './HabitsSettingsSection.tsx'
import { en, NS, zh, type DshUserHabitsKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** dsh-user-habits settings copy. */
    'dsh-user-habits': DshUserHabitsKey
  }
}

/** Required services. */
export const inject = ['slots', 'locale']

/** Apply the browser half of dsh-user-habits. */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => {
    try {
      return ctx.locale.register(NS, { zh, en })
    } catch {
      return () => {}
    }
  }, 'dsh-user-habits: dictionaries')

  const controller = new HabitsSettingsController()

  ctx.slots.inject('settings.section', () => {
    try {
      return ctx.slots.register({
        name: 'settings.section',
        id: NS,
        order: 135,
        label: () => ctx.locale.bind(NS)('settings.title'),
        locale: NS,
        inject: () => controller.inject(),
      }, HabitsSettingsSection)
    } catch {
      return () => {}
    }
  })

  // New-session habit-base selector: only rendered for blank sessions.
  ctx.slots.inject('conversation.input.dock', () => {
    try {
      return ctx.slots.register({
        name: 'conversation.input.dock',
        id: NS,
        order: 120,
        locale: NS,
      }, HabitBaseSelector)
    } catch {
      return () => {}
    }
  })
}
