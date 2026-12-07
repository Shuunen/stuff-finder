import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const itemStatusValidator = v.union(v.literal('bought'), v.literal('for-sell'), v.literal('lost'), v.literal('to-give'))

/**
 * Business fields of an item, sent by the app on create and update
 */
export const itemFields = {
  barcode: v.optional(v.string()),
  box: v.optional(v.string()),
  brand: v.optional(v.string()),
  details: v.optional(v.string()),
  drawer: v.optional(v.number()),
  isPrinted: v.boolean(),
  name: v.string(),
  photos: v.array(v.string()),
  price: v.optional(v.number()),
  reference: v.string(),
  status: itemStatusValidator,
}

// oxlint-disable-next-line import/no-default-export
export default defineSchema({
  items: defineTable({
    ...itemFields,
    barcodeKey: v.optional(v.string()),
    createdAt: v.string(),
    legacyId: v.optional(v.string()),
    referenceKey: v.string(),
    updatedAt: v.string(),
  })
    .index('by_reference_key', ['referenceKey'])
    .index('by_barcode_key', ['barcodeKey'])
    .index('by_legacy_id', ['legacyId']),
})
