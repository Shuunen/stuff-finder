import type { Item } from '../types/item.types'
import { defaultSound } from '../types/sounds.types'
import { defaultStatus } from '../types/status.types'
import { defaultTheme } from '../types/theme.types'
import type { State } from './state.utils'

export function mockItem(data: Partial<Item> = {}): Item {
  return {
    barcode: 'barcode B',
    box: 'B (usb & audio)',
    brand: 'brand B',
    createdAt: '2025-07-16T13:42:26.000Z',
    details: 'details B',
    drawer: 2,
    id: 'rec234',
    isPrinted: false,
    name: 'name B',
    photos: [
      { ref: 'some-storage-id', url: 'https://happy-animal-123.convex.cloud/api/storage/some-storage-id' },
      { ref: 'https://some.url/to/image.jpg', url: 'https://some.url/to/image.jpg' },
    ],
    price: 42,
    reference: 'reference B',
    status: 'bought',
    updatedAt: '2025-07-16T13:42:26.000Z',
    ...data,
  } satisfies Item
}

export function mockState(data: Partial<State> = {}) {
  return {
    credentials: { convexUrl: 'https://happy-animal-123.convex.cloud', wrap: 'wrapA' },
    display: 'list',
    hasUpgradedToConvex: false,
    items: [] satisfies Item[],
    itemsTimestamp: Date.now(),
    sound: defaultSound,
    status: defaultStatus,
    theme: defaultTheme,
    ...data,
  } satisfies State
}
