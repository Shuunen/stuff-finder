import type { FunctionReturnType } from 'convex/server'
import { ConvexError } from 'convex/values'
import { isNil } from 'es-toolkit'
import { dateIso10, nbSpacesIndent, Result, toastSuccess } from 'shuutils'
import { safeParse } from 'valibot'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { defaultImage } from '../constants'
import { getConvexClient } from '../db/convex-client.utils'
import type { Item, ItemPhoto } from '../types/item.types'
import { fetchImageBlob } from './browser.utils'
import { logger } from './logger.utils'
import { itemSchema } from './parsers.utils'
import { state } from './state.utils'
import { normalizePhotoUrl } from './url.utils'

type ItemDoc = FunctionReturnType<typeof api.items.list>[number]

const externalUrlRegex = /^https?:\/\//u

const toUploadRegex = /^(?:https?:\/\/|data:)/u

export const errorCopy = {
  BARCODE_EXISTS: 'Another item already uses this barcode',
  INVALID_ITEM: 'Some fields of this item are invalid',
  ITEM_NOT_FOUND: 'This item no longer exists, it may have been deleted',
  LIST_FAILED: 'Could not load items, check your connection or Settings',
  REFERENCE_EXISTS: 'Another item already uses this reference',
} as const

export function isExternalUrl(ref: string) {
  return externalUrlRegex.test(ref)
}

/**
 * Turns an error into a message that never contains the deployment url
 * @param error the error to describe
 * @param url the deployment url to hide
 * @returns the message
 */
export function describeError(error: unknown, url = state.credentials.convexUrl) {
  const message = error instanceof Error ? error.message : String(error)
  return url === '' ? message : message.replaceAll(url, '<deployment>')
}

/**
 * Gives the user copy of a failed Convex call
 * @param error the error thrown by the Convex client
 * @returns the message to show
 */
export function convexErrorMessage(error: unknown) {
  if (!(error instanceof ConvexError)) return describeError(error)
  const { code, reason } = error.data as { code?: string; reason?: string }
  if (code === 'INVALID_ITEM' && reason !== undefined) return `${errorCopy.INVALID_ITEM}: ${reason}`
  if (code !== undefined && code in errorCopy) return errorCopy[code as keyof typeof errorCopy]
  return describeError(error)
}

/**
 * Gives the photo matching a form photo value, an existing photo keeps its storage ref
 * @param value the photo field value, an url
 * @param photos the photos of the item before the edit
 * @returns the photo, its ref is the url itself when it is a new photo to upload
 */
export function photoValueToPhoto(value: string, photos: ItemPhoto[] = []): ItemPhoto {
  return photos.find(photo => photo.url === value || photo.ref === value) ?? { ref: value, url: value }
}

/**
 * Gives the url to display for a photo form value
 * @param value an external url, a data url, a Convex file url or an empty string
 * @returns the url to display
 */
export function photoValueToImageUrl(value: string) {
  if (value === '') return defaultImage
  if (isExternalUrl(value)) return normalizePhotoUrl(value)
  return value
}

export function itemPhotoToImageUrl(photo?: ItemPhoto) {
  if (photo === undefined) return defaultImage
  if (photo.url === '') {
    logger.warn('photo has no url, showing the default image', { ref: photo.ref })
    return defaultImage
  }
  return photoValueToImageUrl(photo.url)
}

export function itemToImageUrl(item?: Item) {
  return itemPhotoToImageUrl(item?.photos[0])
}

export function fileTypeToExtension(type: string) {
  if (type === 'image/jpeg') return Result.ok('jpg')
  if (type === 'image/svg+xml') return Result.ok('svg')
  if (type === 'image/avif') return Result.ok('avif')
  if (type === 'image/webp') return Result.ok('webp')
  return Result.error(`un-wanted file type : ${type}`)
}

/**
 * Maps a Convex item to the app item
 * @param doc the item returned by the backend
 * @returns the app item, or an error when the backend data is not valid
 */
export function docToItem(doc: ItemDoc) {
  // the schema keeps only the app fields, so _id, _creationTime and legacyId are left out
  const parsed = safeParse(itemSchema, { ...doc, id: doc._id })
  if (!parsed.success) return Result.error(`item "${doc.reference}" is invalid : ${parsed.issues.map(issue => issue.message).join(', ')}`)
  return Result.ok(parsed.output satisfies Item)
}

/**
 * Maps an app item to the fields the backend stores, empty optional values are left out
 * @param item the app item
 * @returns the fields sent to `create` and `update`
 */
export function itemToDoc(item: Item) {
  return {
    isPrinted: item.isPrinted,
    name: item.name,
    photos: item.photos.map(photo => photo.ref),
    reference: item.reference,
    status: item.status,
    ...(item.barcode === '' ? {} : { barcode: item.barcode }),
    ...(item.box === '' ? {} : { box: item.box }),
    ...(item.brand === '' ? {} : { brand: item.brand }),
    ...(item.details === '' ? {} : { details: item.details }),
    ...(item.drawer > 0 ? { drawer: item.drawer } : {}),
    ...(item.price < 0 ? {} : { price: item.price }),
  }
}

function downloadFile(file: Blob, fileName: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function downloadObject(data: Record<string, unknown> | unknown[], fileName: string) {
  const json = JSON.stringify(data, undefined, nbSpacesIndent)
  const blob = new Blob([json], { type: 'application/json' })
  downloadFile(blob, fileName)
  toastSuccess('Download started')
}

export async function getItemsRemotely() {
  try {
    const client = await getConvexClient()
    const docs = await client.query(api.items.list, {})
    const items: Item[] = []
    for (const doc of docs) {
      const item = docToItem(doc)
      if (!item.ok) return item
      items.push(item.value)
    }
    state.itemsTimestamp = Date.now()
    return Result.ok(items)
  } catch (error) {
    logger.error('getItemsRemotely failed', describeError(error))
    return Result.error(errorCopy.LIST_FAILED)
  }
}

export async function downloadItems() {
  const result = await getItemsRemotely()
  if (!result.ok) return result
  // photo urls are bearer urls, they must not end up in files
  const items = result.value.map(item => ({ ...item, photos: item.photos.map(photo => photo.ref) }))
  downloadObject(items, `${dateIso10()}_stuff-finder_items.json`)
  return Result.ok('items downloaded successfully')
}

/**
 * Deletes storage files no item uses any more, a failure is logged and never blocks the caller
 * @param refs the storage ids to delete
 */
export async function removeFilesQuietly(refs: string[]) {
  if (refs.length === 0) return
  try {
    const client = await getConvexClient()
    await client.mutation(api.photos.removeFiles, { ids: refs })
  } catch (error) {
    logger.warn('removeFiles failed', describeError(error))
  }
}

/**
 * Uploads a photo to the Convex file storage
 * @param blob the photo
 * @returns the storage id
 */
export async function uploadPhoto(blob: Blob) {
  try {
    const client = await getConvexClient()
    const uploadUrl = await client.mutation(api.photos.generateUploadUrl, {})
    const response = await fetch(uploadUrl, { body: blob, headers: { 'Content-Type': blob.type }, method: 'POST' })
    if (!response.ok) return Result.error(`upload failed with status ${response.status}`)
    const { storageId } = (await response.json()) as { storageId: string }
    return Result.ok(storageId)
  } catch (error) {
    return Result.error(describeError(error))
  }
}

type PhotoUpload = { photo: ItemPhoto; uploaded?: string } | { error: string }

/**
 * Uploads a photo given as a url, an external url that cannot be downloaded is kept as is
 * @param photo the photo to upload
 * @returns the photo to save and the new storage id, or an error
 */
async function uploadPhotoFromUrl(photo: ItemPhoto): Promise<PhotoUpload> {
  if (!toUploadRegex.test(photo.ref)) return { photo }
  const download = await fetchImageBlob(photo.ref, type => fileTypeToExtension(type).ok)
  const isSupported = download.ok && fileTypeToExtension(download.value.type).ok
  if (!isSupported) return isExternalUrl(photo.ref) ? { photo } : { error: 'this image cannot be read' }
  const upload = await uploadPhoto(download.value)
  if (!upload.ok) return { error: upload.error }
  return { photo: { ref: upload.value, url: photo.url }, uploaded: upload.value }
}

/**
 * Uploads the new photos of an item, all or nothing: on any failure the photos uploaded so far are removed
 * @param item the item with new photos as urls
 * @returns the item with storage ids and the new storage ids, or an error
 */
export async function uploadPhotos(item: Item) {
  const results = await Promise.all(item.photos.map(photo => uploadPhotoFromUrl(photo)))
  const successes = results.flatMap(result => ('photo' in result ? [result] : []))
  const uploaded = successes.flatMap(success => (success.uploaded === undefined ? [] : [success.uploaded]))
  const failedIndex = results.findIndex(result => 'error' in result)
  if (failedIndex !== -1) {
    logger.error('uploadPhotos failed', results[failedIndex])
    await removeFilesQuietly(uploaded)
    return Result.error(`Photo ${failedIndex + 1} of ${results.length} failed to upload, nothing was saved, try again`)
  }
  return Result.ok({ item: { ...item, photos: successes.map(success => success.photo) }, uploaded })
}

// the read follows a write that already succeeded, so a failed read gives the written item instead of an error
async function getItemByReference(reference: string, fallback: Item) {
  try {
    const client = await getConvexClient()
    const doc = await client.query(api.items.getByReference, { reference })
    if (isNil(doc)) return Result.ok(fallback)
    return docToItem(doc)
  } catch (error) {
    logger.warn('getItemByReference failed, using the written item', describeError(error))
    return Result.ok(fallback)
  }
}

async function writeItem(item: Item, write: (client: Awaited<ReturnType<typeof getConvexClient>>, fields: ReturnType<typeof itemToDoc>) => Promise<unknown>) {
  const prepared = await uploadPhotos(item)
  if (!prepared.ok) return prepared
  try {
    const client = await getConvexClient()
    const created = await write(client, itemToDoc(prepared.value.item))
    return Result.ok({ ...prepared.value.item, id: typeof created === 'string' ? created : prepared.value.item.id })
  } catch (error) {
    logger.error('writeItem failed', describeError(error))
    await removeFilesQuietly(prepared.value.uploaded)
    return Result.error(convexErrorMessage(error))
  }
}

export async function addItemRemotely(item: Item) {
  const written = await writeItem(item, (client, fields) => client.mutation(api.items.create, fields))
  if (!written.ok) return written
  return getItemByReference(written.value.reference, written.value)
}

export async function updateItemRemotely(item: Item, currentState = state) {
  const id = item.id as Id<'items'>
  const written = await writeItem(item, (client, fields) => client.mutation(api.items.update, { id, ...fields }))
  if (!written.ok) return written
  const oldRefs = currentState.items.find(one => one.id === item.id)?.photos.map(photo => photo.ref) ?? []
  const newRefs = new Set(written.value.photos.map(photo => photo.ref))
  // replaced photos are removed only once the update succeeded, so a failed save never loses a photo
  await removeFilesQuietly(oldRefs.filter(ref => !newRefs.has(ref) && !isExternalUrl(ref)))
  return getItemByReference(written.value.reference, written.value)
}

export async function deleteItemRemotely(item: Item) {
  try {
    const client = await getConvexClient()
    await client.mutation(api.items.remove, { id: item.id as Id<'items'> })
    return Result.ok('item deleted')
  } catch (error) {
    logger.error('deleteItemRemotely failed', describeError(error))
    return Result.error(convexErrorMessage(error))
  }
}
