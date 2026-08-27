/**
 * Locale dictionaries for dsh-user-habits browser half.
 * zh is the key source; en mirrors it.
 */
export const NS = 'dsh-user-habits' as const

export type DshUserHabitsKey =
  | 'settings.title'
  | 'settings.description'
  | 'settings.loading'
  | 'settings.empty'
  | 'settings.tags'
  | 'settings.summaries'
  | 'settings.enable'
  | 'settings.disable'
  | 'settings.delete'
  | 'settings.refresh'
  | 'settings.extract'
  | 'settings.extractHint'
  | 'settings.error'
  | 'selector.label'
  | 'selector.none'
  | 'selector.core'
  | 'selector.custom'
  | 'selector.customHint'
  | 'selector.injected'
  | 'selector.disableInjection'
  | 'selector.emptyTags'
  | 'settings.edit'
  | 'settings.cancel'
  | 'settings.save'
  | 'settings.decayTitle'
  | 'settings.saveSettings'
  | 'settings.decayDays'
  | 'settings.decayFactor'

export const zh: Record<DshUserHabitsKey, string> = {
  'settings.title': '用户习惯基底',
  'settings.description': '查看和管理从历史会话中提取的用户级、项目级、场景级习惯标签。',
  'settings.loading': '加载中…',
  'settings.empty': '暂无习惯标签。完成会话并触发提取后，标签会显示在这里。',
  'settings.tags': '习惯标签',
  'settings.summaries': '偏好摘要',
  'settings.enable': '启用',
  'settings.disable': '禁用',
  'settings.delete': '删除',
  'settings.refresh': '刷新',
  'settings.extract': '提取当前会话',
  'settings.extractHint': '手动触发当前会话的习惯提取。',
  'settings.error': '加载失败',
  'selector.label': '习惯基底',
  'selector.none': '不使用',
  'selector.core': '核心基底',
  'selector.custom': '自定义',
  'selector.customHint': '选择要注入的标签：',
  'selector.injected': '已注入习惯基底',
  'selector.disableInjection': '关闭注入',
  'selector.emptyTags': '暂无可用标签',
  'settings.edit': '编辑',
  'settings.cancel': '取消',
  'settings.save': '保存',
  'settings.decayTitle': '衰减设置',
  'settings.saveSettings': '保存设置',
  'settings.decayDays': 'decayDays',
  'settings.decayFactor': 'decayFactor',
}

export const en: Record<DshUserHabitsKey, string> = {
  'settings.title': 'User Habits',
  'settings.description': 'View and manage user/project/scene habit tags extracted from past sessions.',
  'settings.loading': 'Loading…',
  'settings.empty': 'No habit tags yet. Finish a session and trigger extraction to see tags here.',
  'settings.tags': 'Habit Tags',
  'settings.summaries': 'Preference Summaries',
  'settings.enable': 'Enable',
  'settings.disable': 'Disable',
  'settings.delete': 'Delete',
  'settings.refresh': 'Refresh',
  'settings.extract': 'Extract current session',
  'settings.extractHint': 'Manually trigger habit extraction for the current session.',
  'settings.error': 'Failed to load',
  'selector.label': 'Habit base',
  'selector.none': 'None',
  'selector.core': 'Core',
  'selector.custom': 'Custom',
  'selector.customHint': 'Select tags to inject:',
  'selector.injected': 'Habit base injected',
  'selector.disableInjection': 'Disable injection',
  'selector.emptyTags': 'No available tags',
  'settings.edit': 'Edit',
  'settings.cancel': 'Cancel',
  'settings.save': 'Save',
  'settings.decayTitle': 'Decay Settings',
  'settings.saveSettings': 'Save settings',
  'settings.decayDays': 'decayDays',
  'settings.decayFactor': 'decayFactor',
}
