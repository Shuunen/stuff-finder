import { debounce } from 'shuutils'
import { parse } from 'valibot'
import { logger } from '../utils/logger.utils'
import { credentialsSchema, displaySchema, themeSchema } from '../utils/parsers.utils'
import { state, watchState } from '../utils/state.utils'
import { db } from './db'
import { convexUpgradeKey } from './db-upgrade'

export async function syncItemsToDb(): Promise<void> {
  try {
    await db.transaction('rw', db.items, db.meta, async () => {
      await db.items.clear()
      if (state.items.length > 0) await db.items.bulkPut(state.items)
      await db.meta.put({ key: 'itemsTimestamp', value: state.itemsTimestamp })
    })
  } catch (error) {
    /* v8 ignore next */
    logger.error('syncItemsToDb failed', error)
  }
}

export async function syncSettingsToDb(): Promise<void> {
  try {
    await db.meta.bulkPut([
      { key: 'credentials', value: state.credentials },
      { key: 'display', value: state.display },
      { key: 'theme', value: state.theme },
    ])
  } catch (error) {
    /* v8 ignore next */
    logger.error('syncSettingsToDb failed', error)
  }
}

type Openable = Readonly<{ delete: () => Promise<void>; open: () => Promise<unknown> }>

/**
 * Opens the database, a failed upgrade deletes and recreates it once so the app still starts, with an empty cache
 * @param database the database to open
 * @returns true when the database is usable
 */
export async function openDatabase(database: Openable = db) {
  try {
    await database.open()
    return true
  } catch (error) {
    logger.error('openDatabase failed, the local cache is deleted and recreated', error)
  }
  try {
    await database.delete()
    await database.open()
    return true
  } catch (error) {
    logger.error('openDatabase failed again, the app runs without local cache', error)
    return false
  }
}

export async function loadFromDexie(): Promise<void> {
  try {
    const [items, credentialsMeta, displayMeta, itemsTimestampMeta, themeMeta, upgradeMeta] = await Promise.all([
      db.items.toArray(),
      db.meta.get('credentials'),
      db.meta.get('display'),
      db.meta.get('itemsTimestamp'),
      db.meta.get('theme'),
      db.meta.get(convexUpgradeKey),
    ])
    if (items.length > 0) state.items = items
    if (credentialsMeta !== undefined) state.credentials = parse(credentialsSchema, credentialsMeta.value)
    if (displayMeta !== undefined) state.display = parse(displaySchema, displayMeta.value)
    if (typeof itemsTimestampMeta?.value === 'number') state.itemsTimestamp = itemsTimestampMeta.value
    if (themeMeta !== undefined) state.theme = parse(themeSchema, themeMeta.value)
    state.hasUpgradedToConvex = upgradeMeta?.value === true
  } catch (error) {
    /* v8 ignore next */
    logger.error('loadFromDexie failed', error)
  }
}

const debounceSyncMs = 300

/* v8 ignore start */
const debouncedItemsSync = debounce(() => {
  void syncItemsToDb()
}, debounceSyncMs)

const debouncedSettingsSync = debounce(() => {
  void syncSettingsToDb()
}, debounceSyncMs)

watchState('items', () => {
  void debouncedItemsSync()
})

watchState(['credentials', 'display', 'theme'], () => {
  void debouncedSettingsSync()
})
/* v8 ignore stop */
