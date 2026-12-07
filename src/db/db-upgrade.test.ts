import type { Table } from 'dexie'
import { logger } from '../utils/logger.utils'
import { convexUpgradeKey, upgradeToConvex } from './db-upgrade'

function mockMeta(entries: Record<string, unknown>) {
  const store = new Map(Object.entries(entries))
  const meta = {
    delete: vi.fn<(key: string) => Promise<void>>(async (key: string) => {
      await Promise.resolve()
      store.delete(key)
    }),
    get: vi.fn<(key: string) => Promise<{ key: string; value: unknown } | undefined>>(async (key: string) => {
      await Promise.resolve()
      return store.has(key) ? { key, value: store.get(key) } : undefined
    }),
    put: vi.fn<(record: { key: string; value: unknown }) => Promise<string>>(async ({ key, value }: { key: string; value: unknown }) => {
      await Promise.resolve()
      store.set(key, value)
      return key
    }),
  }
  return { meta: meta as unknown as Table<{ key: string; value: unknown }, string>, store }
}

describe('db-upgrade', () => {
  beforeEach(() => {
    logger.disable()
  })

  it('upgradeToConvex A keeps the WrapAPI key and drops the Appwrite ids and the items timestamp', async () => {
    const { meta, store } = mockMeta({ credentials: { bucketId: 'b', collectionId: 'c', databaseId: 'd', wrap: 'wrap-key' }, display: 'list', itemsTimestamp: 42 })
    await upgradeToConvex(meta)
    expect(store.get('credentials')).toStrictEqual({ convexUrl: '', wrap: 'wrap-key' })
    expect(store.has('itemsTimestamp')).toBe(false)
    expect(store.get('display')).toBe('list')
    expect(store.get(convexUpgradeKey)).toBe(true)
  })

  it('upgradeToConvex B without previous credentials', async () => {
    const { meta, store } = mockMeta({})
    await upgradeToConvex(meta)
    expect(store.get('credentials')).toStrictEqual({ convexUrl: '', wrap: '' })
  })

  it('upgradeToConvex C with malformed credentials', async () => {
    const { meta, store } = mockMeta({ credentials: { wrap: 42 } })
    await upgradeToConvex(meta)
    expect(store.get('credentials')).toStrictEqual({ convexUrl: '', wrap: '' })
  })
})
