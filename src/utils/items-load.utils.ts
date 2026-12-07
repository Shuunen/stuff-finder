import { toastError, toastInfo } from 'shuutils'
import type { AppStatus } from '../types/status.types'
import { errorCopy } from './database.utils'
import { getItems } from './item.utils'
import { appStatusAfterLoad, state } from './state.utils'

export const itemsLoadCopy = {
  failed: errorCopy.LIST_FAILED,
  loading: 'Loading your items...',
} as const

/**
 * Loads the items and sets the app status, used on start and by the retry button
 * @param currentState the app state
 * @param load the items loader, replaced in tests
 * @returns the load result
 */
export async function loadItems(currentState = state, load = getItems) {
  const result = await load()
  currentState.status = appStatusAfterLoad(result.ok, currentState)
  if (result.ok) toastInfo(result.value)
  else toastError(result.error)
  return result
}

/**
 * Tells what the items status bar shows, an empty cache never reads as an empty list
 * @param status the app status
 * @param itemsCount the number of cached items
 * @returns loading while the first load runs on an empty cache, failed after a failed load, else none
 */
export function itemsLoadView(status: AppStatus, itemsCount: number) {
  if (status === 'failed') return 'failed'
  if (status === 'loading' && itemsCount === 0) return 'loading'
  return 'none'
}
