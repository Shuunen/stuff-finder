import { createState, debounce, isBrowserEnvironment, isTestEnvironment } from 'shuutils'
import { defaultCredentials } from '../constants'
import type { Item } from '../types/item.types'
import { defaultSound } from '../types/sounds.types'
import { type AppStatus, defaultStatus } from '../types/status.types'
import { type Display, defaultTheme } from '../types/theme.types'
import { navigate } from './navigation.utils'

/* v8 ignore start */

let wasSettingsRequired = false

/**
 * Remember that the app waited for a deployment url, only then leaving Settings once the app is ready makes sense
 * @param status the new status
 */
function trackSettingsRequired(status: AppStatus) {
  if (status === 'settings-required') wasSettingsRequired = true
}

/**
 * Handle the status change
 * @param status the new status
 */
function onStatusChangeSync(status: AppStatus) {
  if (isTestEnvironment()) return
  if (status !== 'ready' || !wasSettingsRequired) return
  wasSettingsRequired = false
  if (document.location.pathname.includes('/settings')) navigate('/')
}

const laptopWidth = 1500

const defaultDisplay: Display = isBrowserEnvironment() && globalThis.screen.width < laptopWidth ? 'list' : 'card'

/* v8 ignore stop */

export const { state, watchState } = createState({
  credentials: defaultCredentials,
  display: defaultDisplay,
  items: [] as Item[],
  /** timestamp of the last time items were fetched, in milliseconds */
  itemsTimestamp: 0,
  sound: defaultSound,
  status: defaultStatus,
  /** the display theme of the item list : card or list */
  theme: defaultTheme,
})

const statusDelay = 300

const onStatusChange = debounce(onStatusChangeSync, statusDelay)

watchState('status', () => {
  trackSettingsRequired(state.status)
  onStatusChange(state.status)
})

export type State = typeof state

/**
 * Gives the app status once the first items load is done
 * @param isLoaded true when the items were loaded or are fresh enough
 * @param currentState the app state
 * @returns ready, settings-required when no deployment url is set, else failed while the cached items stay visible
 */
export function appStatusAfterLoad(isLoaded: boolean, currentState = state): AppStatus {
  if (isLoaded) return 'ready'
  if (currentState.credentials.convexUrl === '') return 'settings-required'
  return 'failed'
}
