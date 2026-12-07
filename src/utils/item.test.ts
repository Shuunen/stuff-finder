import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { alignForSnap, clone, nbMsInMinute, Result, sleep } from 'shuutils'
import { resetConvexClient } from '../db/convex-client.utils'
import { convexMock, mockItemDoc } from './database.mock'
import { photoValueToPhoto } from './database.utils'
import { mockFetch } from './fetch.mock'
import { findItemByReference, itemDetailsPath, itemEditPath, itemNameSlug, itemPrintPath } from './item-path.utils'
import {
  addItem,
  areItemsEquivalent,
  boxStringToBox,
  deleteItem,
  drawerStringToDrawer,
  formToItem,
  getItems,
  getRecentItems,
  getUpdatedItems,
  isDataOlderThan,
  itemBoxToRoom,
  itemEditableFields,
  itemForm,
  itemToForm,
  itemToLocation,
  statusStringToStatus,
  updateItem,
} from './item.utils'
import { logger } from './logger.utils'
import { mockItem, mockState } from './mock.utils'
import { state as globalState } from './state.utils'

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register()

// oxlint-disable-next-line vitest/prefer-import-in-mock
vi.mock('convex/browser', () => convexMock.browser)

globalThis.fetch = mockFetch

describe('item.utils', () => {
  beforeEach(() => {
    mockFetch.mockClear()
    convexMock.reset()
    resetConvexClient()
    globalState.credentials = { convexUrl: 'https://happy-animal-123.convex.cloud', wrap: '' }
  })

  it('mockItem A', () => {
    const name = 'super glass tempered shovel'
    const item = mockItem({ name })
    expect(item.name).toBe(name)
    expect(item.photos).toHaveLength(2)
  })

  it('addItem A should create remotely & push locally', async () => {
    const item = mockItem({ id: '' })
    const state = mockState({ items: [mockItem({ id: '1' }), mockItem({ id: '2' })] })
    expect(state.items).toHaveLength(2)
    convexMock.query.mockResolvedValueOnce(mockItemDoc({ _id: 'new-id' as never }))
    const result = await addItem(item, state)
    expect(result.ok).toBe(true) // should be a success to have added the item remotely & locally
    expect(convexMock.mutation).toHaveBeenCalledWith('items:create', expect.objectContaining({ name: 'name B', reference: 'reference B' }))
    expect(state.items.at(-1)?.id).toBe('new-id')
    expect(state.items).toHaveLength(3) // because we just added a new item, the number of items should increase
  })

  it('updateItem A should update remotely & update locally', async () => {
    const item1 = mockItem({ id: '1' })
    const item2 = mockItem({ id: '2' })
    const state = mockState({ items: [item1, item2] })
    expect(state.items).toHaveLength(2)
    convexMock.query.mockResolvedValueOnce(mockItemDoc({ _id: '1' as never, name: 'updated' }))
    const result = await updateItem(item1, state)
    expect(result.ok).toBe(true) // should be a success to have updated the item remotely & locally
    expect(convexMock.mutation).toHaveBeenCalledWith('items:update', expect.objectContaining({ id: '1' }))
    expect(state.items[0]?.name).toBe('updated')
    expect(state.items).toHaveLength(2) // because we just updated an existing item, the number of items should not change
  })

  it('formToItem A default itemForm', () => {
    const item = formToItem(itemForm)
    expect(alignForSnap(item)).toMatchSnapshot()
    expect(item.photos).toHaveLength(0)
  })

  it('formToItem B itemForm with some values', () => {
    const form = clone(itemForm)
    const url = 'https://photos.org/200/200'
    form.fields.price.value = '42'
    form.fields.photo.value = url
    const item = formToItem(form)
    expect(alignForSnap(item)).toMatchSnapshot()
    expect(item.price).toBe(42)
    expect(item.photos).toHaveLength(1)
    expect(item.photos[0]).toStrictEqual({ ref: url, url })
  })

  it('formToItem C an unchanged photo keeps its storage ref', () => {
    const photos = [{ ref: 'kg2storage', url: 'https://x.convex.cloud/api/storage/kg2storage' }]
    const form = clone(itemForm)
    form.fields.photo.value = 'https://x.convex.cloud/api/storage/kg2storage'
    expect(formToItem(form, photos).photos).toStrictEqual(photos)
  })

  it('photoValueToPhoto A matches an existing photo by url or ref, else a new photo', () => {
    const photo = { ref: 'kg2storage', url: 'https://x.convex.cloud/api/storage/kg2storage' }
    expect(photoValueToPhoto(photo.url, [photo])).toBe(photo)
    expect(photoValueToPhoto('kg2storage', [photo])).toBe(photo)
    expect(photoValueToPhoto('https://shop.com/a.jpg')).toStrictEqual({ ref: 'https://shop.com/a.jpg', url: 'https://shop.com/a.jpg' })
  })

  it('itemEditableFields A leaves out id, dates and photo urls', () => {
    const fields = itemEditableFields(mockItem())
    expect(fields).not.toHaveProperty('id')
    expect(fields).not.toHaveProperty('createdAt')
    expect(fields).not.toHaveProperty('updatedAt')
    expect(fields.photos).toStrictEqual(['some-storage-id', 'https://some.url/to/image.jpg'])
  })

  it('findItemByReference A case-insensitive, trimmed', () => {
    const item = mockItem({ reference: 'MBP-M3' })
    expect(findItemByReference(' mbp-m3 ', [item])).toBe(item)
    expect(findItemByReference('other', [item])).toBeUndefined()
    expect(findItemByReference('  ', [item])).toBeUndefined()
  })

  it('itemNameSlug A slug of the name, cut to 60 chars', () => {
    expect(itemNameSlug(mockItem({ name: 'Super Glass Shovel' }))).toBe('super-glass-shovel')
    expect(itemNameSlug(mockItem({ name: 'a'.repeat(80) }))).toHaveLength(60)
  })

  it('item paths A use the encoded reference', () => {
    const item = mockItem({ name: 'Label maker', reference: 'LM/01 a' })
    expect(itemDetailsPath(item)).toBe('/item/details/LM%2F01%20a/label-maker')
    expect(itemEditPath(item)).toBe('/item/edit/LM%2F01%20a')
    expect(itemPrintPath(item)).toBe('/item/print/LM%2F01%20a')
  })

  it('deleteItem A delete an item in state', async () => {
    logger.disable()
    const itemA = mockItem({ id: 'itemA' })
    const stateA = mockState({ items: [itemA, mockItem({ id: 'itemB' })] })
    const result = await deleteItem(itemA, stateA)
    expect(result.ok).toBe(true)
    expect(convexMock.mutation).toHaveBeenCalledWith('items:remove', { id: 'itemA' })
    expect(stateA.items).toHaveLength(1)
    logger.enable()
  })

  it('deleteItem B delete an item not in state', async () => {
    logger.disable()
    const itemA = mockItem({ id: 'itemA' })
    const itemB = mockItem({ id: 'non-existing-id' })
    const stateA = mockState({ items: [itemA] })
    expect(stateA.items).toHaveLength(1)
    const result = await deleteItem(itemB, stateA)
    const { error } = Result.unwrap(result)
    expect(result.ok).toBe(false)
    expect(error).toMatchInlineSnapshot(`"item not found in state"`)
    expect(stateA.items).toHaveLength(1)
    expect(convexMock.mutation).toHaveBeenCalledWith('items:remove', { id: 'non-existing-id' })
    logger.enable()
  })

  it('areItemsEquivalent A should be equivalent', () => {
    const itemLeft = mockItem({ id: 'same' })
    const itemRight = mockItem({ id: 'same' })
    expect(areItemsEquivalent(itemLeft, itemRight)).toBe(true)
  })

  it('areItemsEquivalent B should be equivalent because we dont check id', () => {
    const itemLeft = mockItem({ id: 'same' })
    const itemRight = mockItem({ id: 'different' })
    expect(areItemsEquivalent(itemLeft, itemRight)).toBe(true)
  })

  it('areItemsEquivalent C should not be equivalent', () => {
    const itemLeft = mockItem({ id: 'same' })
    const itemRight = mockItem({ id: 'different', name: 'something else' })
    expect(areItemsEquivalent(itemLeft, itemRight)).toBe(false)
  })

  it('areItemsEquivalent D should not be equivalent because of photo', () => {
    const itemLeft = mockItem({ id: 'same' })
    const itemRight = mockItem({ id: 'same', photos: [] })
    expect(areItemsEquivalent(itemLeft, itemRight)).toBe(false)
  })

  it('itemToForm A mocked item', () => {
    const item = mockItem({ id: 'itemToForm-A' })
    const form = itemToForm(item)
    expect(form).toMatchSnapshot()
  })

  it('itemToForm B mocked item without photo', () => {
    const item = mockItem({ id: 'itemToForm-B', photos: [] })
    const form = itemToForm(item)
    expect(form.fields.photo.value).toBe('')
  })

  it('itemToForm C no item', () => {
    const form = itemToForm()
    expect(form).toMatchSnapshot()
  })

  it('itemToForm D no price', () => {
    const item = mockItem({ price: -1 })
    const form = itemToForm(item)
    expect(form.fields.price.value).toBe('')
  })

  it('itemToForm E with price', () => {
    const item = mockItem({ price: 42 })
    const form = itemToForm(item)
    expect(form.fields.price.value).toBe('42')
  })

  it('itemToLocation A complete data', () => {
    expect(itemToLocation(mockItem())).toMatchInlineSnapshot(`"Entrée B‧2 (usb & audio)"`)
  })

  it('itemToLocation B no box', () => {
    const item = mockItem({ box: '' })
    expect(itemToLocation(item)).toMatchInlineSnapshot(`""`)
  })

  it('itemToLocation C partial box without details', () => {
    // @ts-expect-error for testing purposes
    const item = mockItem({ box: 'G' })
    expect(itemToLocation(item)).toMatchInlineSnapshot(`"G‧2"`)
  })

  it('itemToLocation D no drawer', () => {
    const item = mockItem({ box: 'S (sdb)', drawer: -1 })
    expect(itemToLocation(item)).toMatchInlineSnapshot(`"Salle de bain S (sdb)"`)
  })

  it('itemToLocation E room box', () => {
    const item = mockItem({ box: 'Salon', drawer: 2 })
    expect(itemToLocation(item)).toMatchInlineSnapshot(`"Salon‧2"`)
  })

  it('itemToLocation F room box no drawer', () => {
    const item = mockItem({ box: 'Salon', drawer: -1 })
    expect(itemToLocation(item)).toMatchInlineSnapshot(`"Salon"`)
  })

  it('itemBoxToRoom A', () => {
    expect(itemBoxToRoom('A (apple)')).toMatchInlineSnapshot(`"entrée"`)
  })

  it('itemBoxToRoom B', () => {
    // @ts-expect-error for testing purposes
    expect(itemBoxToRoom('zz')).toMatchInlineSnapshot(`undefined`)
  })

  it('itemBoxToRoom C', () => {
    expect(itemBoxToRoom('C (couteau)')).toMatchInlineSnapshot(`"salon"`)
  })

  it('itemBoxToRoom D empty box', () => {
    expect(itemBoxToRoom('')).toMatchInlineSnapshot(`undefined`)
  })

  it('itemBoxToRoom E room box', () => {
    expect(itemBoxToRoom('Salon')).toMatchInlineSnapshot(`"salon"`)
  })

  it('statusStringToStatus A lost', () => {
    expect(statusStringToStatus('lost')).toMatchInlineSnapshot(`"lost"`)
  })

  it('statusStringToStatus B bought', () => {
    expect(statusStringToStatus('bought')).toMatchInlineSnapshot(`"bought"`)
  })

  it('statusStringToStatus C to-give', () => {
    expect(statusStringToStatus('to-give')).toMatchInlineSnapshot(`"to-give"`)
  })

  it('statusStringToStatus D for-sell', () => {
    expect(statusStringToStatus('for-sell')).toMatchInlineSnapshot(`"for-sell"`)
  })

  it('statusStringToStatus E unhandled status', () => {
    expect(statusStringToStatus('hehe')).toMatchInlineSnapshot(`"bought"`)
  })

  it('drawerStringToDrawer A valid', () => {
    expect(drawerStringToDrawer('2')).toBe(2)
  })

  it('drawerStringToDrawer B empty', () => {
    expect(drawerStringToDrawer('')).toBe(-1)
  })

  it('drawerStringToDrawer C NaN', () => {
    expect(drawerStringToDrawer('hehe')).toBe(-1)
  })

  it('boxStringToBox A valid', () => {
    expect(boxStringToBox('A (apple)')).toMatchInlineSnapshot(`"A (apple)"`)
  })

  it('boxStringToBox B invalid', () => {
    expect(boxStringToBox('hehe')).toBe('')
  })

  it('isDataOlderThan A', () => {
    expect(isDataOlderThan(0, 0), 'data is considered older if time 0').toBe(true)
  })

  it('isDataOlderThan B', async () => {
    const timestamp = Date.now()
    await sleep(100)
    expect(isDataOlderThan(50, timestamp), 'data is older than 50ms after waiting 100ms').toBe(true)
  })

  it('isDataOlderThan C', async () => {
    const timestamp = Date.now()
    await sleep(50)
    expect(isDataOlderThan(100, timestamp), 'data is not older than 100ms after waiting 50ms').toBe(false)
  })

  it('isDataOlderThan D 2 minutes older than 1 minute', () => {
    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    expect(isDataOlderThan(nbMsInMinute, twoMinutesAgo)).toBe(true)
  })

  it('getItems A items empty, items not fresh => fetch successful', async () => {
    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    const result = await getItems([], twoMinutesAgo)
    const { error, value } = Result.unwrap(result)
    expect(error).toBeUndefined()
    expect(value?.includes('0 items loaded')).toBe(true)
    expect(convexMock.query).toHaveBeenCalledWith('items:list', {})
  })

  it('getItems B items empty, items fresh => fetch successful', async () => {
    const twoMsAgo = Date.now() - 2
    const result = await getItems([], twoMsAgo)
    const { error, value } = Result.unwrap(result)
    expect(error).toBeUndefined()
    expect(value?.includes('0 items loaded')).toBe(true)
    expect(convexMock.query).toHaveBeenCalledWith('items:list', {})
  })

  it('getItems C items not empty, items not fresh => fetch successful', async () => {
    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    const result = await getItems([mockItem()], twoMinutesAgo)
    const { error, value } = Result.unwrap(result)
    expect(error).toBeUndefined()
    expect(value?.includes('0 items loaded')).toBe(true)
    expect(convexMock.query).toHaveBeenCalledWith('items:list', {})
  })

  it('getItems D items not empty, items not fresh => fetch failed', async () => {
    convexMock.query.mockRejectedValueOnce(new Error('some error'))
    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    const result = await getItems([mockItem()], twoMinutesAgo)
    const { error } = Result.unwrap(result)
    expect(error).toBe('Could not load items, check your connection or Settings')
    expect(convexMock.query).toHaveBeenCalledWith('items:list', {})
  })

  it('getItems E items not empty, items fresh => no fetch', async () => {
    const twoMsAgo = Date.now() - 2
    const result = await getItems([mockItem()], twoMsAgo)
    const { error, value } = Result.unwrap(result)
    expect(error).toBeUndefined()
    expect(value).toMatchInlineSnapshot(`"tasks are fresh (now)"`)
    expect(convexMock.query).not.toHaveBeenCalled()
  })

  it('getItems H no deployment url => error, no fetch', async () => {
    globalState.credentials = { convexUrl: '', wrap: '' }
    const result = await getItems([], 0)
    expect(result.ok).toBe(false)
    expect(convexMock.query).not.toHaveBeenCalled()
  })

  it('getItems F offline with cached items => return cache, no fetch', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    const result = await getItems([mockItem()], twoMinutesAgo)
    const { error, value } = Result.unwrap(result)
    expect(error).toBeUndefined()
    expect(value).toBe('offline — 1 cached items available')
    expect(convexMock.query).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('getItems G offline with no cached items => error, no fetch', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const twoMinutesAgo = Date.now() - 2 * 60 * 1000
    const result = await getItems([], twoMinutesAgo)
    const { error } = Result.unwrap(result)
    expect(error).toMatchInlineSnapshot(`"offline and no cached items available"`)
    expect(convexMock.query).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe('getRecentItems', () => {
  it('returns the newest items first and respects the count', () => {
    const items = ['2025-01-01', '2025-03-01', '2025-02-01'].map(date => ({ ...mockItem(), createdAt: date }))
    expect(getRecentItems(items, 2).map(item => item.createdAt)).toStrictEqual(['2025-03-01', '2025-02-01'])
  })
})

describe('getUpdatedItems', () => {
  it('returns the latest updated items first and ignores never updated ones', () => {
    const created = '2025-01-01'
    const items = [created, '2025-02-01', '2025-03-01', '2025-04-01'].map((date, index) => ({ ...mockItem({ id: `id-${index}` }), createdAt: created, updatedAt: date }))
    expect(getUpdatedItems(items, 2).map(item => item.id)).toStrictEqual(['id-3', 'id-2'])
  })

  it('leaves out the excluded items and still fills the count', () => {
    const created = '2025-01-01'
    const items = ['2025-02-01', '2025-03-01', '2025-04-01'].map((date, index) => ({ ...mockItem({ id: `id-${index}` }), createdAt: created, updatedAt: date }))
    const excluded = items.slice(2)
    expect(getUpdatedItems(items, 2, excluded).map(item => item.id)).toStrictEqual(['id-1', 'id-0'])
  })
})
