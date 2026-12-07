import { v } from 'convex/values'
import { mutation } from './_generated/server'
import { removeUnusedFiles } from './helpers'

export const generateUploadUrl = mutation({
  args: {},
  handler: ctx => ctx.storage.generateUploadUrl(),
})

/**
 * Deletes the given storage ids that no item uses, used to clean orphan uploads and replaced photos
 * Malformed and already deleted ids are skipped without throwing
 */
export const removeFiles = mutation({
  args: { ids: v.array(v.string()) },
  handler: (ctx, { ids }) => removeUnusedFiles(ctx, ids),
})
