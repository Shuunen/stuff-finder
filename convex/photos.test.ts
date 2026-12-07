// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { api } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'

const modules = import.meta.glob('./**/*.ts')

const baseItem = {
  isPrinted: false,
  name: 'Anti spy detector',
  photos: [],
  reference: 'x13-anti-spy',
  status: 'bought' as const,
}

function setup() {
  return convexTest(schema, modules)
}

type Test = ReturnType<typeof setup>

function storeFile(test: Test) {
  return test.run(ctx => ctx.storage.store(new Blob(['photo'], { type: 'image/webp' })))
}

function fileExists(test: Test, id: Id<'_storage'>) {
  return test.run(async ctx => (await ctx.db.system.get(id)) !== null)
}

describe('photos generateUploadUrl', () => {
  it('returns an upload url', async () => {
    const test = setup()
    const url = await test.mutation(api.photos.generateUploadUrl, {})
    expect(url).toBeTypeOf('string')
    expect(url).not.toBe('')
  })
})

describe('photos removeFiles', () => {
  it('deletes unused files and keeps the ones an item uses', async () => {
    const test = setup()
    const unusedFile = await storeFile(test)
    const usedFile = await storeFile(test)
    await test.mutation(api.items.create, { ...baseItem, photos: [usedFile] })
    const removed = await test.mutation(api.photos.removeFiles, { ids: [unusedFile, unusedFile, usedFile] })
    expect(removed).toStrictEqual([unusedFile])
    await expect(fileExists(test, unusedFile)).resolves.toBe(false)
    await expect(fileExists(test, usedFile)).resolves.toBe(true)
  })

  it('skips external urls, malformed and already deleted ids', async () => {
    const test = setup()
    const deletedFile = await storeFile(test)
    await test.run(ctx => ctx.storage.delete(deletedFile))
    const removed = await test.mutation(api.photos.removeFiles, { ids: ['https://example.com/a.jpg', 'not-a-storage-id', deletedFile] })
    expect(removed).toStrictEqual([])
  })
})
