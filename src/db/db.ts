import { Dexie, type Table } from 'dexie'
import type { Item } from '../types/item.types'
import { logger } from '../utils/logger.utils'
import { upgradeToConvex } from './db-upgrade'

type MetaRecord = {
  key: string
  value: unknown
}

const appwriteVersion = 1

const convexVersion = 2

class StuffFinderDb extends Dexie {
  public items: Table<Item, string>
  public meta!: Table<MetaRecord, string>

  public constructor() {
    super('stuff-finder')
    this.version(appwriteVersion).stores({
      items: '$id',
      meta: 'key',
    })
    // Appwrite items were keyed by $id, Convex items by id: a primary key cannot change, so the cache moves to a new table
    // the old table is kept but emptied, deleting a table needs a null schema
    this.version(convexVersion)
      .stores({
        items: '$id',
        itemsById: 'id',
        meta: 'key',
      })
      .upgrade(async transaction => {
        await transaction.table('items').clear()
        await upgradeToConvex(transaction.table('meta'))
      })
    this.items = this.table('itemsById')
    // a newer release is opening the database in another tab: closing it here means this old tab never blocks that upgrade
    this.on('versionchange', () => {
      this.close({ disableAutoOpen: true })
      logger.showError('Stuff Finder was updated in another tab, reload this page')
      return false
    })
  }
}

export const db = new StuffFinderDb()
