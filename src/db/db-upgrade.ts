import type { Table } from 'dexie'
import { logger } from '../utils/logger.utils'

/** meta key set by the upgrade, so Settings can explain why the deployment URL is asked */
export const convexUpgradeKey = 'convexUpgrade'

type MetaTable = Table<{ key: string; value: unknown }, string>

/**
 * Dexie v2 upgrade, from the Appwrite to the Convex backend: the Appwrite credentials are dropped, the WrapAPI key is kept
 * The cached items live in a new table, so they start empty and the next fetch fills them
 * @param meta the meta table of the database being upgraded
 */
export async function upgradeToConvex(meta: MetaTable) {
  const credentials = await meta.get('credentials')
  const previous = credentials?.value
  const wrap = typeof previous === 'object' && previous !== null && 'wrap' in previous && typeof previous.wrap === 'string' ? previous.wrap : ''
  await meta.put({ key: 'credentials', value: { convexUrl: '', wrap } })
  await meta.delete('itemsTimestamp')
  await meta.put({ key: convexUpgradeKey, value: true })
  logger.info('upgradeToConvex done, the Convex deployment URL is now required')
}
