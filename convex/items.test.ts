// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { invariant } from 'es-toolkit'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { schemaVersion } from './helpers'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')

const baseItem = {
  isPrinted: false,
  name: 'Anti spy detector',
  photos: [],
  reference: 'X13-anti-spy',
  status: 'bought' as const,
}

function setup() {
  return convexTest(schema, modules)
}

type Test = ReturnType<typeof setup>

function storeFile(test: Test) {
  return test.run(ctx => ctx.storage.store(new Blob(['photo'], { type: 'image/webp' })))
}

async function deletedFileId(test: Test) {
  const id = await storeFile(test)
  await test.run(ctx => ctx.storage.delete(id))
  return id
}

function fileExists(test: Test, id: Id<'_storage'>) {
  return test.run(async ctx => (await ctx.db.system.get(id)) !== null)
}

describe('items health', () => {
  it('returns the schema version', async () => {
    const test = setup()
    await expect(test.query(api.items.health, {})).resolves.toStrictEqual({ schemaVersion })
  })
})

describe('items create', () => {
  it('creates an item with dates and keys', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, { ...baseItem, barcode: ' 123ABC ' })
    const doc = await test.run(ctx => ctx.db.get(id))
    invariant(doc, 'item should exist')
    expect(doc.referenceKey).toBe('x13-anti-spy')
    expect(doc.barcodeKey).toBe('123abc')
    expect(doc.createdAt).toBe(doc.updatedAt)
    expect(doc.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/u)
    expect(doc.legacyId).toBeUndefined()
  })

  it('does not store a barcode key for an empty barcode', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, { ...baseItem, barcode: '  ' })
    const doc = await test.run(ctx => ctx.db.get(id))
    expect(doc?.barcodeKey).toBeUndefined()
  })

  it('allows two items without barcode', async () => {
    const test = setup()
    await test.mutation(api.items.create, { ...baseItem, barcode: '' })
    await test.mutation(api.items.create, { ...baseItem, barcode: '', reference: 'other' })
    await expect(test.query(api.items.list, {})).resolves.toHaveLength(2)
  })

  it('rejects a reference already used, case-insensitive', async () => {
    const test = setup()
    await test.mutation(api.items.create, baseItem)
    await expect(test.mutation(api.items.create, { ...baseItem, reference: ' x13-ANTI-spy' })).rejects.toMatchObject({ data: { code: 'REFERENCE_EXISTS', value: 'x13-anti-spy' } })
  })

  it('rejects a barcode already used, case-insensitive', async () => {
    const test = setup()
    await test.mutation(api.items.create, { ...baseItem, barcode: 'abc' })
    await expect(test.mutation(api.items.create, { ...baseItem, barcode: 'ABC', reference: 'other' })).rejects.toMatchObject({ data: { code: 'BARCODE_EXISTS', value: 'abc' } })
  })

  it('rejects an empty name', async () => {
    const test = setup()
    await expect(test.mutation(api.items.create, { ...baseItem, name: ' ' })).rejects.toMatchObject({ data: { code: 'INVALID_ITEM', field: 'name' } })
  })

  it('rejects an empty reference', async () => {
    const test = setup()
    await expect(test.mutation(api.items.create, { ...baseItem, reference: ' ' })).rejects.toMatchObject({ data: { code: 'INVALID_ITEM', field: 'reference' } })
  })

  it('rejects more than 20 photos', async () => {
    const test = setup()
    const photos = Array.from({ length: 21 }, (_item, index) => `https://example.com/${index}.jpg`)
    await expect(test.mutation(api.items.create, { ...baseItem, photos })).rejects.toMatchObject({ data: { code: 'INVALID_ITEM', field: 'photos' } })
  })

  it('rejects an empty photo ref', async () => {
    const test = setup()
    await expect(test.mutation(api.items.create, { ...baseItem, photos: [''] })).rejects.toMatchObject({ data: { code: 'INVALID_ITEM', field: 'photos' } })
  })

  it('rejects a photo ref longer than 64 chars', async () => {
    const test = setup()
    await expect(test.mutation(api.items.create, { ...baseItem, photos: ['a'.repeat(65)] })).rejects.toMatchObject({ data: { code: 'INVALID_ITEM', field: 'photos' } })
  })

  it('accepts a long external photo url', async () => {
    const test = setup()
    const url = `https://example.com/${'a'.repeat(100)}.jpg`
    await test.mutation(api.items.create, { ...baseItem, photos: [url] })
    const [item] = await test.query(api.items.list, {})
    expect(item?.photos).toStrictEqual([{ ref: url, url }])
  })
})

describe('items list', () => {
  it('returns no items on an empty deployment', async () => {
    const test = setup()
    await expect(test.query(api.items.list, {})).resolves.toStrictEqual([])
  })

  it('resolves photo refs and hides the internal keys', async () => {
    const test = setup()
    const fileId = await storeFile(test)
    await test.mutation(api.items.create, { ...baseItem, barcode: '42', photos: [fileId, 'http://example.com/a.jpg'] })
    const [item] = await test.query(api.items.list, {})
    invariant(item, 'item should be listed')
    expect(item).not.toHaveProperty('referenceKey')
    expect(item).not.toHaveProperty('barcodeKey')
    expect(item.barcode).toBe('42')
    expect(item.photos[0]?.ref).toBe(fileId)
    expect(item.photos[0]?.url).toMatch(/^https:\/\/.+\/api\/storage\//u)
    expect(item.photos[1]).toStrictEqual({ ref: 'http://example.com/a.jpg', url: 'http://example.com/a.jpg' })
  })

  it('returns an empty url for a deleted or malformed photo', async () => {
    const test = setup()
    const deletedId = await deletedFileId(test)
    await test.mutation(api.items.create, { ...baseItem, photos: [deletedId, 'not-a-storage-id'] })
    const [item] = await test.query(api.items.list, {})
    expect(item?.photos).toStrictEqual([
      { ref: deletedId, url: '' },
      { ref: 'not-a-storage-id', url: '' },
    ])
  })
})

describe('items getByReference', () => {
  it('finds an item case-insensitively', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, baseItem)
    const item = await test.query(api.items.getByReference, { reference: ' X13-ANTI-SPY ' })
    expect(item?._id).toBe(id)
  })

  it('returns nothing for an unknown reference', async () => {
    const test = setup()
    await expect(test.query(api.items.getByReference, { reference: 'unknown' })).resolves.toBeNull()
  })

  it('returns nothing for an empty reference', async () => {
    const test = setup()
    await expect(test.query(api.items.getByReference, { reference: ' ' })).resolves.toBeNull()
  })
})

describe('items update', () => {
  it('updates the fields and keeps the creation date and legacy id', async () => {
    const test = setup()
    const id = await test.run(ctx => ctx.db.insert('items', { ...baseItem, createdAt: '2025-02-09T23:51:44.371+00:00', legacyId: 'x13-anti-spy', referenceKey: 'x13-anti-spy', updatedAt: '2025-02-09T23:51:44.371+00:00' }))
    await test.mutation(api.items.update, { ...baseItem, barcode: 'NEW', id, name: 'Renamed' })
    const doc = await test.run(ctx => ctx.db.get(id))
    invariant(doc, 'item should exist')
    expect(doc.name).toBe('Renamed')
    expect(doc.barcodeKey).toBe('new')
    expect(doc.createdAt).toBe('2025-02-09T23:51:44.371+00:00')
    expect(doc.updatedAt).not.toBe('2025-02-09T23:51:44.371+00:00')
    expect(doc.legacyId).toBe('x13-anti-spy')
  })

  it('removes an optional field left out of the update', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, { ...baseItem, barcode: 'abc', brand: 'Temu' })
    await test.mutation(api.items.update, { ...baseItem, id })
    const doc = await test.run(ctx => ctx.db.get(id))
    expect(doc?.brand).toBeUndefined()
    expect(doc?.barcodeKey).toBeUndefined()
  })

  it('accepts the item keeping its own reference and barcode', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, { ...baseItem, barcode: 'abc' })
    await test.mutation(api.items.update, { ...baseItem, barcode: 'ABC', id, reference: 'X13-ANTI-SPY' })
    const doc = await test.run(ctx => ctx.db.get(id))
    expect(doc?.reference).toBe('X13-ANTI-SPY')
  })

  it('rejects a reference used by another item', async () => {
    const test = setup()
    await test.mutation(api.items.create, baseItem)
    const id = await test.mutation(api.items.create, { ...baseItem, reference: 'other' })
    await expect(test.mutation(api.items.update, { ...baseItem, id })).rejects.toMatchObject({ data: { code: 'REFERENCE_EXISTS' } })
  })

  it('rejects a barcode used by another item', async () => {
    const test = setup()
    await test.mutation(api.items.create, { ...baseItem, barcode: 'abc' })
    const id = await test.mutation(api.items.create, { ...baseItem, reference: 'other' })
    await expect(test.mutation(api.items.update, { ...baseItem, barcode: 'abc', id, reference: 'other' })).rejects.toMatchObject({ data: { code: 'BARCODE_EXISTS' } })
  })

  it('rejects an unknown item', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, baseItem)
    await test.run(ctx => ctx.db.delete(id))
    await expect(test.mutation(api.items.update, { ...baseItem, id })).rejects.toMatchObject({ data: { code: 'ITEM_NOT_FOUND', id } })
  })
})

describe('items remove', () => {
  it('deletes the item and its unused photos, keeps shared ones', async () => {
    const test = setup()
    const ownFile = await storeFile(test)
    const sharedFile = await storeFile(test)
    const id = await test.mutation(api.items.create, { ...baseItem, photos: [ownFile, sharedFile, 'https://example.com/a.jpg'] })
    await test.mutation(api.items.create, { ...baseItem, photos: [sharedFile], reference: 'other' })
    await test.mutation(api.items.remove, { id })
    await expect(test.query(api.items.list, {})).resolves.toHaveLength(1)
    await expect(fileExists(test, ownFile)).resolves.toBe(false)
    await expect(fileExists(test, sharedFile)).resolves.toBe(true)
  })

  it('rejects an unknown item', async () => {
    const test = setup()
    const id = await test.mutation(api.items.create, baseItem)
    await test.mutation(api.items.remove, { id })
    await expect(test.mutation(api.items.remove, { id })).rejects.toMatchObject({ data: { code: 'ITEM_NOT_FOUND' } })
  })
})

describe('items dedupeByLegacyId', () => {
  it('keeps the oldest item of each legacy id and deletes unused photos', async () => {
    const test = setup()
    const sharedFile = await storeFile(test)
    const extraFile = await storeFile(test)
    const imported = { ...baseItem, createdAt: '2025-01-01T00:00:00.000Z', referenceKey: 'x13-anti-spy', updatedAt: '2025-01-01T00:00:00.000Z' }
    const keptId = await test.run(ctx => ctx.db.insert('items', { ...imported, legacyId: 'x13', photos: [sharedFile] }))
    const duplicateId = await test.run(ctx => ctx.db.insert('items', { ...imported, legacyId: 'x13', photos: [sharedFile, extraFile] }))
    await test.run(ctx => ctx.db.insert('items', { ...imported, legacyId: 'unique', reference: 'unique', referenceKey: 'unique' }))
    await test.mutation(api.items.create, { ...baseItem, reference: 'not-imported' })
    const result = await test.mutation(internal.items.dedupeByLegacyId, {})
    expect(result).toStrictEqual({ removedFiles: [extraFile], removedItems: [{ id: duplicateId, legacyId: 'x13' }] })
    const items = await test.query(api.items.list, {})
    const ids = items.map(item => item._id)
    expect(ids).toHaveLength(3)
    expect(ids).toContain(keptId)
    await expect(fileExists(test, sharedFile)).resolves.toBe(true)
  })

  it('does nothing without duplicates', async () => {
    const test = setup()
    await test.mutation(api.items.create, baseItem)
    await expect(test.mutation(internal.items.dedupeByLegacyId, {})).resolves.toStrictEqual({ removedFiles: [], removedItems: [] })
  })
})
