import { v } from 'convex/values'
import { isNil } from 'es-toolkit'
import type { Doc, Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server'
import { checkItem, checkUnique, itemError, nowIso, refToUrl, removeUnusedFiles, schemaVersion, toKey } from './helpers'
import { itemFields } from './schema'

export const health = query({
  args: {},
  handler: () => ({ schemaVersion }),
})

/**
 * Shapes a stored item for the app: internal keys removed, photo refs resolved to urls
 * @param ctx the query context
 * @param doc the stored item
 * @returns the item as the app reads it
 */
async function toAppItem(ctx: QueryCtx, doc: Doc<'items'>) {
  const { barcodeKey: _barcodeKey, referenceKey: _referenceKey, photos, ...fields } = doc
  const resolved = await Promise.all(photos.map(async ref => ({ ref, url: await refToUrl(ctx, ref, doc._id) })))
  return { ...fields, photos: resolved }
}

export const list = query({
  args: {},
  handler: async ctx => {
    const docs = await ctx.db.query('items').collect()
    return Promise.all(docs.map(doc => toAppItem(ctx, doc)))
  },
})

export const getByReference = query({
  args: { reference: v.string() },
  handler: async (ctx, { reference }) => {
    const referenceKey = toKey(reference)
    if (referenceKey === undefined) return undefined
    const doc = await ctx.db
      .query('items')
      .withIndex('by_reference_key', search => search.eq('referenceKey', referenceKey))
      .first()
    return isNil(doc) ? undefined : toAppItem(ctx, doc)
  },
})

export const create = mutation({
  args: itemFields,
  handler: async (ctx, fields) => {
    const keys = checkItem(fields)
    await checkUnique(ctx, keys)
    const now = nowIso()
    return ctx.db.insert('items', { ...fields, ...keys, createdAt: now, updatedAt: now })
  },
})

async function getOrThrow(ctx: QueryCtx, id: Id<'items'>) {
  const doc = await ctx.db.get(id)
  if (isNil(doc)) throw itemError('ITEM_NOT_FOUND', { id })
  return doc
}

export const update = mutation({
  args: { id: v.id('items'), ...itemFields },
  handler: async (ctx, { id, ...fields }) => {
    const existing = await getOrThrow(ctx, id)
    const keys = checkItem(fields)
    await checkUnique(ctx, keys, id)
    const { createdAt, legacyId } = existing
    await ctx.db.replace(id, { ...fields, ...keys, createdAt, ...(legacyId === undefined ? {} : { legacyId }), updatedAt: nowIso() })
  },
})

export const remove = mutation({
  args: { id: v.id('items') },
  handler: async (ctx, { id }) => {
    const existing = await getOrThrow(ctx, id)
    await ctx.db.delete(id)
    await removeUnusedFiles(ctx, existing.photos)
  },
})

/**
 * Groups items by legacy id, oldest first
 * @param docs the items
 * @returns the groups holding more than one item
 */
function duplicatesByLegacyId(docs: Doc<'items'>[]) {
  const groups = new Map<string, Doc<'items'>[]>()
  for (const doc of docs) if (doc.legacyId !== undefined) groups.set(doc.legacyId, [...(groups.get(doc.legacyId) ?? []), doc])
  return [...groups.values()].filter(group => group.length > 1).map(group => group.toSorted((first, second) => first._creationTime - second._creationTime))
}

/**
 * Removes the items imported twice, run with `npx convex run items:dedupeByLegacyId`
 * Keeps the oldest item of each legacy id and deletes the photos no remaining item uses
 */
export const dedupeByLegacyId = internalMutation({
  args: {},
  handler: async ctx => {
    const groups = duplicatesByLegacyId(await ctx.db.query('items').collect())
    const extras = groups.flatMap(group => group.slice(1))
    await Promise.all(extras.map(doc => ctx.db.delete(doc._id)))
    const removedFiles = await removeUnusedFiles(
      ctx,
      extras.flatMap(doc => doc.photos),
    )
    const removedItems = extras.map(doc => ({ id: doc._id, legacyId: doc.legacyId }))
    console.log('dedupeByLegacyId', { removedFiles, removedItems })
    return { removedFiles, removedItems }
  },
})
