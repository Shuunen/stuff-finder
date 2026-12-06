import type { InferOutput } from 'valibot'
import type { itemPhotoSchema, itemSchema } from '../utils/parsers.utils'

type ItemInfer = InferOutput<typeof itemSchema>

/**
 * A photo of an item
 * @example { ref: "kg2abc...", url: "https://happy-animal-123.convex.cloud/api/storage/..." }
 */
export type ItemPhoto = InferOutput<typeof itemPhotoSchema>

export type Item = {
  /**
   * @description Barcode of the item (optional)
   * @example "1234567890123"
   */
  barcode: ItemInfer['barcode']
  /**
   * @description Storage box where the item is located
   * @example "A (apple)", "H (hardware)"
   */
  box: ItemInfer['box']
  /**
   * @description Brand or manufacturer of the item
   * @example "Apple", "Sony", "Samsung"
   */
  brand: ItemInfer['brand']
  /**
   * @description The date when the item was created
   * @example "2025-02-09T23:51:44.371Z"
   */
  createdAt: ItemInfer['createdAt']
  /**
   * @description Additional details or description about the item
   * @example "MacBook Pro 16-inch, Space Gray, excellent condition"
   */
  details: ItemInfer['details']
  /**
   * @description Drawer number where the item is stored (-1 if not in a drawer)
   * @example 1, 2, 3, etc.
   */
  drawer: ItemInfer['drawer']
  /**
   * @description Unique identifier for the item, the Convex document id
   * @example "kd7c9d3f8b2a4e6f1a0b9c8d7e6f5a4b"
   */
  id: ItemInfer['id']
  /**
   * @description Whether the item sticker has been printed
   * @example true
   */
  isPrinted: ItemInfer['isPrinted']
  /**
   * @description Name of the item (required)
   * @example "MacBook Pro", "Sony WH-1000XM4"
   */
  name: ItemInfer['name']
  /**
   * @description Photos of the item, each with its ref (Convex storage id or external url) and its displayable url
   * @example [{ ref: "kg2abc...", url: "https://happy-animal-123.convex.cloud/api/storage/..." }]
   */
  photos: ItemInfer['photos']
  /**
   * @description Price of the item (-1 if not set)
   * @example 1299, 26.99
   */
  price: ItemInfer['price']
  /**
   * @description Reference number or SKU of the item (required)
   * @example "MBP-2023-16-SG"
   */
  reference: ItemInfer['reference']
  /**
   * @description Current status of the item
   * @example "bought"
   */
  status: ItemInfer['status']
  /**
   * @description The date when the item was last updated, empty when unknown
   * @example "2025-02-10T08:12:01.371Z"
   */
  updatedAt: ItemInfer['updatedAt']
}

export type ItemSuggestions = Record<keyof Item, string[]>
