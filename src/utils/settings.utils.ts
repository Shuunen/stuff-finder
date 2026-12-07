import { Result } from 'shuutils'
import { checkConvexUrl } from '../db/convex-client.utils'
import { syncItemsToDb, syncSettingsToDb } from '../db/db-init'
import type { AppStatus } from '../types/status.types'
import { state } from './state.utils'

const convexUrlRegex = /^https:\/\/[a-z0-9-]+\.convex\.cloud$/u

const wrapRegex = /^\w*$/u

/** the pages that still make sense without a deployment url */
const pathsWithoutSettings = new Set(['/kitchen-sink', '/settings'])

export const settingsCopy = {
  checking: 'Checking...',
  invalidUrl: 'Use your deployment URL, like https://happy-animal-123.convex.cloud',
  invalidWrap: 'The WrapAPI key only holds letters, digits and underscores',
  offline: 'You are offline, connect to save the URL',
  success: 'Connected to Convex',
} as const

/**
 * Cleans a pasted deployment url: trims it, drops trailing slashes and turns the http actions host into the client one
 * @param raw the url typed or pasted by the user
 * @returns the normalised url, still to be validated
 */
export function normalizeConvexUrl(raw: string) {
  return raw
    .trim()
    .replace(/\/+$/u, '')
    .replace(/\.convex\.site$/u, '.convex.cloud')
}

/**
 * Tells if a url has the shape of a Convex cloud deployment url, local dev urls are not accepted
 * @param raw the url typed or pasted by the user
 * @returns true when the normalised url is valid
 */
export function isConvexUrlValid(raw: string) {
  return convexUrlRegex.test(normalizeConvexUrl(raw))
}

/**
 * Gives the error to show under the url field while typing
 * @param raw the url typed or pasted by the user
 * @returns the error copy, empty when there is nothing to say
 */
export function convexUrlFieldError(raw: string) {
  if (raw.trim() === '' || isConvexUrlValid(raw)) return ''
  return settingsCopy.invalidUrl
}

type SaveSettingsDeps = Readonly<{
  check: typeof checkConvexUrl
  currentState: typeof state
  isOnline: () => boolean
  persistItems: typeof syncItemsToDb
  persistSettings: typeof syncSettingsToDb
}>

const defaultDeps: SaveSettingsDeps = {
  check: checkConvexUrl,
  currentState: state,
  isOnline: () => globalThis.navigator.onLine,
  persistItems: syncItemsToDb,
  persistSettings: syncSettingsToDb,
}

/**
 * Checks and saves the settings, the deployment must answer with the expected schema before anything is stored
 * @param input the raw field values
 * @param input.convexUrl the deployment url, never logged
 * @param input.wrap the optional WrapAPI key
 * @param deps the dependencies, replaced in tests
 * @returns the success copy, or an error copy for the user
 */
export async function saveSettings(input: Readonly<{ convexUrl: string; wrap: string }>, deps = defaultDeps) {
  const convexUrl = normalizeConvexUrl(input.convexUrl)
  const wrap = input.wrap.trim()
  if (!convexUrlRegex.test(convexUrl)) return Result.error(settingsCopy.invalidUrl)
  if (!wrapRegex.test(wrap)) return Result.error(settingsCopy.invalidWrap)
  if (!deps.isOnline()) return Result.error(settingsCopy.offline)
  const check = await deps.check(convexUrl)
  if (!check.ok) return check
  const { currentState } = deps
  // another deployment holds other data, never show the previous one
  if (convexUrl !== currentState.credentials.convexUrl) {
    currentState.items = []
    currentState.itemsTimestamp = 0
    await deps.persistItems()
  }
  currentState.credentials = { convexUrl, wrap }
  // the debounced sync would be lost by the reload that follows, so persist right now
  await deps.persistSettings()
  return Result.ok(settingsCopy.success)
}

/**
 * Tells if the app still waits for a deployment url, the status is only set this way by the first load
 * @param status the app status
 * @returns true when the features that need items should be hidden
 */
export function isSettingsRequired(status: AppStatus) {
  return status === 'settings-required'
}

/**
 * Tells if a page should send the user to Settings, nothing but Settings makes sense without a deployment url
 * @param isRequired true while the app waits for a deployment url
 * @param path the current path
 * @returns true when the page should redirect to Settings
 */
export function shouldRedirectToSettings(isRequired: boolean, path: string) {
  return isRequired && !pathsWithoutSettings.has(path)
}
