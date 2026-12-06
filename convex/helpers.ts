import { ConvexError } from 'convex/values'
import { isNil } from 'es-toolkit'
import type { Doc, Id } from './_generated/dataModel'
import type { MutationCtx, QueryCtx } from './_generated/server'

/**
 * Bumped together with `expectedSchemaVersion` in the app when the backend contract changes
 */
export const schemaVersion = 1

const photosMaxCount = 20

const photoRefMaxLength = 64

// two matches are enough to know if another item than the one being written uses a key
const uniqueProbeSize = 2

const externalUrlRegex = /^https?:\/\//u

type ItemErrorCode = 'BARCODE_EXISTS' | 'INVALID_ITEM' | 'ITEM_NOT_FOUND' | 'REFERENCE_EXISTS'

export function itemError(code: ItemErrorCode, details: Record<string, string>) {
  return new ConvexError({ code, ...details })
}

export function nowIso() {
  return new Date().toISOString()
}

/**
 * Case-insensitive key used to enforce uniqueness of references and barcodes
 * @param value the reference or barcode
 * @returns the trimmed lower-case value, or undefined when empty
 */
export function toKey(value?: string) {
  const key = value?.trim().toLowerCase() ?? ''
  return key === '' ? undefined : key
}

export function isExternalUrl(ref: string) {
  return externalUrlRegex.test(ref)
}

function checkPhotos(photos: string[]) {
  if (photos.length > photosMaxCount) throw itemError('INVALID_ITEM', { field: 'photos', reason: `at most ${photosMaxCount} photos` })
  const invalid = photos.find(ref => !isExternalUrl(ref) && (ref === '' || ref.length > photoRefMaxLength))
  if (invalid !== undefined) throw itemError('INVALID_ITEM', { field: 'photos', reason: `invalid photo ref "${invalid}"` })
}

/**
 * Validates the fields the schema cannot express and returns the keys to store
 * @param item the item fields sent by the app
 * @returns the reference and barcode keys
 */
export function checkItem(item: Pick<Doc<'items'>, 'barcode' | 'name' | 'photos' | 'reference'>) {
  if (item.name.trim() === '') throw itemError('INVALID_ITEM', { field: 'name', reason: 'name is required' })
  checkPhotos(item.photos)
  return itemKeys(item)
}

type ItemKeys = {
  barcodeKey?: string
  referenceKey: string
}

function itemKeys(item: Pick<Doc<'items'>, 'barcode' | 'reference'>) {
  const referenceKey = toKey(item.reference)
  if (referenceKey === undefined) throw itemError('INVALID_ITEM', { field: 'reference', reason: 'reference is required' })
  const keys: ItemKeys = { referenceKey }
  const barcodeKey = toKey(item.barcode)
  if (barcodeKey !== undefined) keys.barcodeKey = barcodeKey
  return keys
}

/**
 * Throws when another item already uses the reference or the barcode (case-insensitive), inside the mutation transaction
 * @param ctx the mutation context
 * @param keys the keys of the item being written
 * @param exceptId the id of the item being updated, if any
 */
export async function checkUnique(ctx: MutationCtx, keys: ItemKeys, exceptId?: Id<'items'>) {
  const { barcodeKey, referenceKey } = keys
  const sameReference = await ctx.db
    .query('items')
    .withIndex('by_reference_key', query => query.eq('referenceKey', referenceKey))
    .take(uniqueProbeSize)
  if (sameReference.some(item => item._id !== exceptId)) throw itemError('REFERENCE_EXISTS', { value: referenceKey })
  if (barcodeKey === undefined) return
  const sameBarcode = await ctx.db
    .query('items')
    .withIndex('by_barcode_key', query => query.eq('barcodeKey', barcodeKey))
    .take(uniqueProbeSize)
  if (sameBarcode.some(item => item._id !== exceptId)) throw itemError('BARCODE_EXISTS', { value: barcodeKey })
}

/**
 * Resolves a photo ref to a displayable url
 * @param ctx the query context
 * @param ref a Convex storage id or an external url
 * @param itemId the item id, for logs
 * @returns the url, or an empty string when the storage id is malformed or deleted
 */
export async function refToUrl(ctx: QueryCtx, ref: string, itemId: Id<'items'>) {
  if (isExternalUrl(ref)) return ref
  const storageId = ctx.db.system.normalizeId('_storage', ref)
  const url = isNil(storageId) ? undefined : await ctx.storage.getUrl(storageId)
  if (!isNil(url)) return url
  console.warn('photo not found', { itemId, ref })
  return ''
}

/**
 * Lists the photo refs used by at least one item
 * O(n) scan of the items table, fine at ~1k items, re-check past ~3000
 * @param ctx the mutation context
 * @returns the used refs
 */
async function usedRefs(ctx: MutationCtx) {
  const items = await ctx.db.query('items').collect()
  return new Set(items.flatMap(item => item.photos))
}

async function removeFile(ctx: MutationCtx, ref: string) {
  const storageId = ctx.db.system.normalizeId('_storage', ref)
  const file = isNil(storageId) ? undefined : await ctx.db.system.get(storageId)
  if (isNil(file)) {
    console.warn('skipped missing file', { ref })
    return undefined
  }
  await ctx.storage.delete(file._id)
  return ref
}

/**
 * Deletes the given storage ids that no item uses any more, skipping external urls, malformed and already deleted ids
 * @param ctx the mutation context
 * @param refs the photo refs to delete when unused
 * @returns the deleted storage ids
 */
export async function removeUnusedFiles(ctx: MutationCtx, refs: string[]) {
  const used = await usedRefs(ctx)
  const candidates = [...new Set(refs)].filter(ref => !isExternalUrl(ref) && !used.has(ref))
  const removed = await Promise.all(candidates.map(ref => removeFile(ctx, ref)))
  return removed.filter(ref => ref !== undefined)
}
