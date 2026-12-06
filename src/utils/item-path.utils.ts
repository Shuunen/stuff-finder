import { slugify } from 'shuutils'
import type { Item } from '../types/item.types'
import { state } from './state.utils'

const nameSlugMaxLength = 60

function referenceKey(reference: string) {
  return reference.trim().toLowerCase()
}

/**
 * Finds an item by its reference, case-insensitive like the backend uniqueness rule
 * @param reference the reference, from an url or a form
 * @param items the items to look into
 * @returns the item, if any
 */
export function findItemByReference(reference: string, items = state.items) {
  const key = referenceKey(reference)
  if (key === '') return undefined
  return items.find(item => referenceKey(item.reference) === key)
}

/**
 * The readable part of a details url, informative only, ignored for the lookup
 * @param item the item
 * @returns the slug of the item name
 */
export function itemNameSlug(item: Item) {
  return slugify(item.name).slice(0, nameSlugMaxLength)
}

export function itemDetailsPath(item: Item) {
  return `/item/details/${encodeURIComponent(item.reference)}/${itemNameSlug(item)}`
}

export function itemEditPath(item: Item) {
  return `/item/edit/${encodeURIComponent(item.reference)}`
}

export function itemPrintPath(item: Item) {
  return `/item/print/${encodeURIComponent(item.reference)}`
}
