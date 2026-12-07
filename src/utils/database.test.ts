import { ConvexError } from 'convex/values'
import { invariant } from 'es-toolkit'
import { Result } from 'shuutils'
import { resetConvexClient } from '../db/convex-client.utils'
import { convexMock, mockItemDoc } from './database.mock'
import {
  addItemRemotely,
  convexErrorMessage,
  deleteItemRemotely,
  describeError,
  docToItem,
  downloadItems,
  downloadObject,
  errorCopy,
  fileTypeToExtension,
  getItemsRemotely,
  isExternalUrl,
  itemPhotoToImageUrl,
  itemToDoc,
  itemToImageUrl,
  photoValueToImageUrl,
  removeFilesQuietly,
  updateItemRemotely,
  uploadPhoto,
  uploadPhotos,
} from './database.utils'
import { logger } from './logger.utils'
import { mockItem, mockState } from './mock.utils'
import { state } from './state.utils'

// oxlint-disable-next-line vitest/prefer-import-in-mock
vi.mock('convex/browser', () => convexMock.browser)

const deploymentUrl = 'https://happy-animal-123.convex.cloud'

const newPhotoUrl = 'https://shop.com/photo.jpg'

type FetchInit = { body?: Blob; method?: string }

type FetchResponse = { blob?: () => Promise<Blob>; json?: () => Promise<unknown>; ok?: boolean; status?: number }

async function defaultFetch(_input: RequestInfo | URL, init?: FetchInit): Promise<FetchResponse> {
  await Promise.resolve()
  if (init?.method === 'POST') return { json: () => Promise.resolve({ storageId: 'new-storage-id' }), ok: true, status: 200 }
  return { blob: () => Promise.resolve(new Blob(['photo'], { type: 'image/jpeg' })) }
}

const fetchMock = vi.fn<typeof defaultFetch>(defaultFetch)

globalThis.fetch = fetchMock as unknown as typeof fetch

function mutationNames() {
  return convexMock.mutation.mock.calls.map(([name]) => name)
}

describe('database.utils', () => {
  beforeEach(() => {
    state.credentials = { convexUrl: deploymentUrl, wrap: '' }
    state.items = []
    resetConvexClient()
    convexMock.reset()
    fetchMock.mockReset()
    fetchMock.mockImplementation(defaultFetch)
    logger.disable()
  })

  it('isExternalUrl A http and https urls', () => {
    expect(isExternalUrl('https://shop.com/a.jpg')).toBe(true)
    expect(isExternalUrl('http://shop.com/a.jpg')).toBe(true)
  })

  it('isExternalUrl B storage id and data url', () => {
    expect(isExternalUrl('kg2abc')).toBe(false)
    expect(isExternalUrl('data:image/webp;base64,abc')).toBe(false)
  })

  it('describeError A hides the deployment url', () => {
    expect(describeError(new Error(`failed to fetch ${deploymentUrl}/api/query`))).toBe('failed to fetch <deployment>/api/query')
  })

  it('describeError B non error value and empty url', () => {
    expect(describeError('plain failure', '')).toBe('plain failure')
  })

  it('convexErrorMessage A known codes', () => {
    expect(convexErrorMessage(new ConvexError({ code: 'REFERENCE_EXISTS' }))).toBe(errorCopy.REFERENCE_EXISTS)
    expect(convexErrorMessage(new ConvexError({ code: 'BARCODE_EXISTS' }))).toBe(errorCopy.BARCODE_EXISTS)
    expect(convexErrorMessage(new ConvexError({ code: 'ITEM_NOT_FOUND' }))).toBe(errorCopy.ITEM_NOT_FOUND)
  })

  it('convexErrorMessage B invalid item with its reason', () => {
    expect(convexErrorMessage(new ConvexError({ code: 'INVALID_ITEM', reason: 'name is required' }))).toBe(`${errorCopy.INVALID_ITEM}: name is required`)
  })

  it('convexErrorMessage C invalid item without reason', () => {
    expect(convexErrorMessage(new ConvexError({ code: 'INVALID_ITEM' }))).toBe(errorCopy.INVALID_ITEM)
  })

  it('convexErrorMessage D unknown code and no code', () => {
    expect(convexErrorMessage(new ConvexError({ code: 'SOMETHING_ELSE' }))).toContain('SOMETHING_ELSE')
    expect(convexErrorMessage(new ConvexError({ other: 'value' }))).toContain('value')
  })

  it('convexErrorMessage E plain error', () => {
    expect(convexErrorMessage(new Error('network down'))).toBe('network down')
  })

  it('photoValueToImageUrl A empty value', () => {
    expect(photoValueToImageUrl('')).toBe('/assets/no-visual.svg')
  })

  it('photoValueToImageUrl B external url is normalized', () => {
    expect(photoValueToImageUrl('https://m.media-amazon.com/images/I/71abc._AC_SX679_.jpg')).toBe('https://m.media-amazon.com/images/I/71abc._SL500_.jpg')
  })

  it('photoValueToImageUrl C data url is kept', () => {
    expect(photoValueToImageUrl('data:image/webp;base64,abc')).toBe('data:image/webp;base64,abc')
  })

  it('itemPhotoToImageUrl A no photo', () => {
    expect(itemPhotoToImageUrl()).toBe('/assets/no-visual.svg')
  })

  it('itemPhotoToImageUrl B photo without url falls back to the default image', () => {
    expect(itemPhotoToImageUrl({ ref: 'deleted-id', url: '' })).toBe('/assets/no-visual.svg')
  })

  it('itemPhotoToImageUrl C photo with url', () => {
    expect(itemPhotoToImageUrl({ ref: 'some-id', url: `${deploymentUrl}/api/storage/some-id` })).toBe(`${deploymentUrl}/api/storage/some-id`)
  })

  it('itemToImageUrl A item with photos and no item', () => {
    expect(itemToImageUrl(mockItem())).toBe(`${deploymentUrl}/api/storage/some-storage-id`)
    expect(itemToImageUrl()).toBe('/assets/no-visual.svg')
  })

  it('fileTypeToExtension', () => {
    expect(fileTypeToExtension('image/jpeg')).toStrictEqual(Result.ok('jpg'))
    expect(fileTypeToExtension('image/svg+xml')).toStrictEqual(Result.ok('svg'))
    expect(fileTypeToExtension('image/avif')).toStrictEqual(Result.ok('avif'))
    expect(fileTypeToExtension('image/webp')).toStrictEqual(Result.ok('webp'))
    expect(fileTypeToExtension('image/png').ok).toBe(false)
  })

  it('docToItem A maps a full document', () => {
    const result = docToItem(mockItemDoc({ legacyId: 'reference-b' }))
    invariant(result.ok, 'docToItem should succeed')
    expect(result.value).toStrictEqual({ ...mockItem(), photos: [mockItem().photos[0]] })
  })

  it('docToItem B fills absent optional fields', () => {
    const result = docToItem(mockItemDoc({ barcode: undefined, box: undefined, brand: undefined, details: undefined, drawer: undefined, photos: [], price: undefined }))
    invariant(result.ok, 'docToItem should succeed')
    expect(result.value.barcode).toBe('')
    expect(result.value.box).toBe('')
    expect(result.value.drawer).toBe(-1)
    expect(result.value.price).toBe(-1)
  })

  it('docToItem C rejects an invalid document', () => {
    const result = docToItem(mockItemDoc({ name: '' }))
    expect(result.ok).toBe(false)
  })

  it('itemToDoc A sends refs and the filled fields', () => {
    expect(itemToDoc(mockItem())).toStrictEqual({
      barcode: 'barcode B',
      box: 'B (usb & audio)',
      brand: 'brand B',
      details: 'details B',
      drawer: 2,
      isPrinted: false,
      name: 'name B',
      photos: ['some-storage-id', 'https://some.url/to/image.jpg'],
      price: 42,
      reference: 'reference B',
      status: 'bought',
    })
  })

  it('itemToDoc B leaves empty optional values out', () => {
    expect(itemToDoc(mockItem({ barcode: '', box: '', brand: '', details: '', drawer: -1, photos: [], price: -1 }))).toStrictEqual({
      isPrinted: false,
      name: 'name B',
      photos: [],
      reference: 'reference B',
      status: 'bought',
    })
  })

  it('itemToDoc C keeps a zero price', () => {
    expect(itemToDoc(mockItem({ price: 0 })).price).toBe(0)
  })

  it('downloadObject A', () => {
    expect(() => {
      downloadObject({ wow: 14 }, 'file.txt')
    }).not.toThrow()
  })

  it('getItemsRemotely A success', async () => {
    convexMock.query.mockResolvedValueOnce([mockItemDoc(), mockItemDoc({ _id: 'rec567' as never, reference: 'other' })])
    const result = await getItemsRemotely()
    invariant(result.ok, 'getItemsRemotely should succeed')
    expect(result.value).toHaveLength(2)
    expect(result.value[1]?.id).toBe('rec567')
    expect(convexMock.constructed).toHaveBeenCalledOnce()
  })

  it('getItemsRemotely B reuses the client of the same url', async () => {
    await getItemsRemotely()
    await getItemsRemotely()
    expect(convexMock.constructed).toHaveBeenCalledOnce()
  })

  it('getItemsRemotely C invalid document', async () => {
    convexMock.query.mockResolvedValueOnce([mockItemDoc({ name: '' })])
    const result = await getItemsRemotely()
    expect(result.ok).toBe(false)
  })

  it('getItemsRemotely D network failure', async () => {
    convexMock.query.mockRejectedValueOnce(new Error('offline'))
    const result = await getItemsRemotely()
    expect(result).toStrictEqual(Result.error(errorCopy.LIST_FAILED))
  })

  it('downloadItems A success without photo urls', async () => {
    convexMock.query.mockResolvedValueOnce([mockItemDoc()])
    const result = await downloadItems()
    expect(result.ok).toBe(true)
  })

  it('downloadItems B failure', async () => {
    convexMock.query.mockRejectedValueOnce(new Error('offline'))
    const result = await downloadItems()
    expect(result.ok).toBe(false)
  })

  it('removeFilesQuietly A nothing to remove', async () => {
    await removeFilesQuietly([])
    expect(convexMock.mutation).not.toHaveBeenCalled()
  })

  it('removeFilesQuietly B removes the given ids', async () => {
    await removeFilesQuietly(['a', 'b'])
    expect(convexMock.mutation).toHaveBeenCalledWith('photos:removeFiles', { ids: ['a', 'b'] })
  })

  it('removeFilesQuietly C a failure does not throw', async () => {
    convexMock.mutation.mockRejectedValueOnce(new Error('offline'))
    await expect(removeFilesQuietly(['a'])).resolves.toBeUndefined()
  })

  it('uploadPhoto A success', async () => {
    const result = await uploadPhoto(new Blob(['photo'], { type: 'image/jpeg' }))
    expect(result).toStrictEqual(Result.ok('new-storage-id'))
    expect(fetchMock).toHaveBeenCalledWith('https://happy-animal-123.convex.cloud/api/storage/upload?token=abc', expect.objectContaining({ method: 'POST' }))
  })

  it('uploadPhoto B upload refused', async () => {
    fetchMock.mockResolvedValueOnce({ json: () => Promise.resolve({}), ok: false, status: 413 })
    const result = await uploadPhoto(new Blob(['photo'], { type: 'image/jpeg' }))
    expect(result).toStrictEqual(Result.error('upload failed with status 413'))
  })

  it('uploadPhoto C upload url failure', async () => {
    convexMock.mutation.mockRejectedValueOnce(new Error('offline'))
    const result = await uploadPhoto(new Blob(['photo'], { type: 'image/jpeg' }))
    expect(result).toStrictEqual(Result.error('offline'))
  })

  it('uploadPhotos A stored photos are kept as is', async () => {
    const item = mockItem({ photos: [{ ref: 'some-storage-id', url: 'url' }] })
    const result = await uploadPhotos(item)
    expect(result).toStrictEqual(Result.ok({ item, uploaded: [] }))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uploadPhotos B a new photo url is uploaded', async () => {
    const result = await uploadPhotos(mockItem({ photos: [{ ref: newPhotoUrl, url: newPhotoUrl }] }))
    invariant(result.ok, 'uploadPhotos should succeed')
    expect(result.value.item.photos).toStrictEqual([{ ref: 'new-storage-id', url: newPhotoUrl }])
    expect(result.value.uploaded).toStrictEqual(['new-storage-id'])
  })

  it('uploadPhotos C an external url that cannot be downloaded is kept', async () => {
    fetchMock.mockRejectedValueOnce(new Error('cors'))
    const result = await uploadPhotos(mockItem({ photos: [{ ref: newPhotoUrl, url: newPhotoUrl }] }))
    invariant(result.ok, 'uploadPhotos should succeed')
    expect(result.value.item.photos).toStrictEqual([{ ref: newPhotoUrl, url: newPhotoUrl }])
  })

  it('uploadPhotos D a data url that cannot be read fails', async () => {
    fetchMock.mockResolvedValueOnce({ blob: () => Promise.resolve(new Blob(['text'], { type: 'text/plain' })) })
    const dataUrl = 'data:text/plain;base64,abc'
    const result = await uploadPhotos(mockItem({ photos: [{ ref: dataUrl, url: dataUrl }] }))
    expect(result).toStrictEqual(Result.error('Photo 1 of 1 failed to upload, nothing was saved, try again'))
  })

  it('uploadPhotos E a failed upload removes the photos uploaded so far', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: FetchInit): Promise<FetchResponse> => {
      if (init?.method !== 'POST') return { blob: () => Promise.resolve(new Blob([input instanceof globalThis.Request ? input.url : input.toString()], { type: 'image/jpeg' })) }
      // the uploaded blob holds its source url, the second photo is refused
      const source = (await init.body?.text()) ?? ''
      return source.includes('other') ? { json: () => Promise.resolve({}), ok: false, status: 500 } : { json: () => Promise.resolve({ storageId: 'first-storage-id' }), ok: true, status: 200 }
    })
    const result = await uploadPhotos(
      mockItem({
        photos: [
          { ref: newPhotoUrl, url: newPhotoUrl },
          { ref: 'https://shop.com/other.jpg', url: 'https://shop.com/other.jpg' },
        ],
      }),
    )
    expect(result).toStrictEqual(Result.error('Photo 2 of 2 failed to upload, nothing was saved, try again'))
    expect(convexMock.mutation).toHaveBeenCalledWith('photos:removeFiles', { ids: ['first-storage-id'] })
  })

  it('addItemRemotely A creates the item and returns the stored one', async () => {
    const result = await addItemRemotely(mockItem({ id: '', photos: [] }))
    invariant(result.ok, 'addItemRemotely should succeed')
    expect(result.value.id).toBe('rec234')
    expect(mutationNames()).toStrictEqual(['items:create'])
    expect(convexMock.query).toHaveBeenCalledWith('items:getByReference', { reference: 'reference B' })
  })

  it('addItemRemotely B a rejected create removes the new uploads', async () => {
    convexMock.mutation.mockImplementation(async (name: string) => {
      await Promise.resolve()
      if (name === 'items:create') throw new ConvexError({ code: 'REFERENCE_EXISTS' })
      if (name === 'photos:generateUploadUrl') return 'https://upload.url'
      return []
    })
    const result = await addItemRemotely(mockItem({ photos: [{ ref: newPhotoUrl, url: newPhotoUrl }] }))
    expect(result).toStrictEqual(Result.error(errorCopy.REFERENCE_EXISTS))
    expect(convexMock.mutation).toHaveBeenCalledWith('photos:removeFiles', { ids: ['new-storage-id'] })
  })

  it('addItemRemotely C photo upload failure', async () => {
    fetchMock.mockResolvedValueOnce({ blob: () => Promise.resolve(new Blob(['text'], { type: 'text/plain' })) })
    const result = await addItemRemotely(mockItem({ photos: [{ ref: 'data:text/plain;base64,abc', url: 'data:text/plain;base64,abc' }] }))
    expect(result.ok).toBe(false)
    expect(mutationNames()).not.toContain('items:create')
  })

  it('addItemRemotely D created item not found afterwards still succeeds with the written item', async () => {
    convexMock.query.mockResolvedValueOnce(undefined)
    const item = mockItem({ id: '', photos: [] })
    const result = await addItemRemotely(item)
    invariant(result.ok, 'addItemRemotely should succeed')
    expect(result.value.reference).toBe(item.reference)
  })

  it('addItemRemotely E reading the created item fails but the save went through', async () => {
    convexMock.query.mockRejectedValueOnce(new Error('offline'))
    convexMock.mutation.mockImplementation(async (name: string) => {
      await Promise.resolve()
      return name === 'items:create' ? 'created-id' : []
    })
    const item = mockItem({ id: '', photos: [] })
    const result = await addItemRemotely(item)
    expect(result).toStrictEqual(Result.ok({ ...item, id: 'created-id' }))
  })

  it('updateItemRemotely A removes the replaced photos once the update succeeded', async () => {
    const original = mockItem({
      photos: [
        { ref: 'old-storage-id', url: 'old-url' },
        { ref: 'https://shop.com/kept.jpg', url: 'https://shop.com/kept.jpg' },
      ],
    })
    const currentState = mockState({ items: [original] })
    const result = await updateItemRemotely({ ...original, photos: [{ ref: newPhotoUrl, url: newPhotoUrl }] }, currentState)
    expect(result.ok).toBe(true)
    expect(mutationNames()).toStrictEqual(['photos:generateUploadUrl', 'items:update', 'photos:removeFiles'])
    expect(convexMock.mutation).toHaveBeenCalledWith('items:update', expect.objectContaining({ id: 'rec234', photos: ['new-storage-id'] }))
    expect(convexMock.mutation).toHaveBeenLastCalledWith('photos:removeFiles', { ids: ['old-storage-id'] })
  })

  it('updateItemRemotely B unchanged photos remove nothing', async () => {
    const original = mockItem({ photos: [{ ref: 'kept-storage-id', url: 'url' }] })
    const result = await updateItemRemotely(original, mockState({ items: [original] }))
    expect(result.ok).toBe(true)
    expect(mutationNames()).toStrictEqual(['items:update'])
  })

  it('updateItemRemotely E item missing from the state removes nothing', async () => {
    const result = await updateItemRemotely(mockItem({ photos: [] }), mockState())
    expect(result.ok).toBe(true)
    expect(mutationNames()).toStrictEqual(['items:update'])
  })

  it('updateItemRemotely C unknown item in state and rejected update', async () => {
    convexMock.mutation.mockRejectedValueOnce(new ConvexError({ code: 'ITEM_NOT_FOUND' }))
    const result = await updateItemRemotely(mockItem({ photos: [] }), mockState())
    expect(result).toStrictEqual(Result.error(errorCopy.ITEM_NOT_FOUND))
  })

  it('updateItemRemotely D photo upload failure', async () => {
    fetchMock.mockResolvedValueOnce({ blob: () => Promise.resolve(new Blob(['text'], { type: 'text/plain' })) })
    const result = await updateItemRemotely(mockItem({ photos: [{ ref: 'data:text/plain;base64,abc', url: 'x' }] }), mockState())
    expect(result.ok).toBe(false)
  })

  it('deleteItemRemotely A success', async () => {
    const result = await deleteItemRemotely(mockItem())
    expect(result).toStrictEqual(Result.ok('item deleted'))
    expect(convexMock.mutation).toHaveBeenCalledWith('items:remove', { id: 'rec234' })
  })

  it('deleteItemRemotely B failure', async () => {
    convexMock.mutation.mockRejectedValueOnce(new ConvexError({ code: 'ITEM_NOT_FOUND' }))
    const result = await deleteItemRemotely(mockItem())
    expect(result).toStrictEqual(Result.error(errorCopy.ITEM_NOT_FOUND))
  })
})
