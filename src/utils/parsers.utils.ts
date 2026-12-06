import { array, boolean, fallback, minValue, nonEmpty, number, object, picklist, pipe, string } from 'valibot'
import { defaultCredentials, itemBoxes, itemStatus } from '../constants'

export const credentialsSchema = fallback(
  object({
    convexUrl: fallback(string(), ''),
    wrap: fallback(string(), ''),
  }),
  defaultCredentials,
)

export const displaySchema = fallback(picklist(['card', 'list'] as const), 'card' as const)

export const themeSchema = fallback(picklist(['dark', 'light'] as const), 'light' as const)

const itemRequiredStringSchema = pipe(string(), nonEmpty())

export const itemPhotoSchema = object({
  ref: pipe(string(), nonEmpty()),
  url: string(),
})

export const itemSchema = object({
  barcode: fallback(string(), ''),
  box: fallback(picklist(['', ...itemBoxes]), ''),
  brand: fallback(string(), ''),
  createdAt: pipe(string(), nonEmpty()),
  details: fallback(string(), ''),
  drawer: fallback(number(), -1),
  id: pipe(string(), nonEmpty()),
  isPrinted: fallback(boolean(), false),
  name: itemRequiredStringSchema,
  photos: fallback(array(itemPhotoSchema), []),
  price: fallback(pipe(number(), minValue(0)), -1),
  reference: itemRequiredStringSchema,
  status: picklist(itemStatus),
  updatedAt: fallback(string(), ''),
})

export const itemsSchema = array(itemSchema)
