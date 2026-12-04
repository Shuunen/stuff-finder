// oxlint-disable no-null, no-magic-numbers
import { array, boolean, fallback, maxLength, minValue, nonEmpty, nullish, number, object, picklist, pipe, string } from 'valibot'
import { defaultCredentials, itemBoxes, itemStatus, uuidMaxLength } from '../constants'

export const credentialsSchema = fallback(
  object({
    bucketId: fallback(string(), ''),
    collectionId: fallback(string(), ''),
    databaseId: fallback(string(), ''),
    wrap: fallback(string(), ''),
  }),
  defaultCredentials,
)

export const displaySchema = fallback(picklist(['card', 'list'] as const), 'card' as const)

export const themeSchema = fallback(picklist(['dark', 'light'] as const), 'light' as const)

const itemRequiredStringSchema = pipe(string(), nonEmpty())

export const itemSchema = object({
  $createdAt: pipe(string(), nonEmpty()),
  $id: pipe(string(), nonEmpty(), maxLength(uuidMaxLength)),
  $updatedAt: fallback(string(), ''),
  barcode: fallback(string(), ''),
  box: fallback(picklist(['', ...itemBoxes]), ''),
  brand: fallback(string(), ''),
  details: fallback(string(), ''),
  drawer: fallback(number(), -1),
  isPrinted: fallback(boolean(), false),
  name: itemRequiredStringSchema,
  photos: fallback(array(string()), []),
  price: pipe(number(), minValue(0)),
  reference: itemRequiredStringSchema,
  status: picklist(itemStatus),
})

export const itemsSchema = array(itemSchema)

export const itemModelSchema = object({
  barcode: fallback(nullish(string()), null),
  box: fallback(nullish(picklist(itemBoxes)), null),
  brand: fallback(nullish(string()), null),
  details: fallback(nullish(string()), null),
  drawer: fallback(nullish(picklist([1, 2, 3, 4, 5, 6, 7, 8, 9])), null),
  isPrinted: fallback(boolean(), false),
  name: itemRequiredStringSchema, // required
  // oxlint-disable-next-line unicorn/max-nested-calls
  photos: fallback(nullish(array(string())), null),
  // oxlint-disable-next-line unicorn/max-nested-calls
  price: fallback(nullish(pipe(number(), minValue(0))), null),
  reference: itemRequiredStringSchema, // required
  status: picklist(itemStatus), // required
})
