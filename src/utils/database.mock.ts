import { type FunctionReference, type FunctionReturnType, getFunctionName } from 'convex/server'
import type { api } from '../../convex/_generated/api'

type ItemDoc = FunctionReturnType<typeof api.items.list>[number]

export function mockItemDoc(data: Partial<ItemDoc> = {}): ItemDoc {
  return {
    _creationTime: 1_752_673_346_000,
    _id: 'rec234' as ItemDoc['_id'],
    barcode: 'barcode B',
    box: 'B (usb & audio)',
    brand: 'brand B',
    createdAt: '2025-07-16T13:42:26.000Z',
    details: 'details B',
    drawer: 2,
    isPrinted: false,
    name: 'name B',
    photos: [{ ref: 'some-storage-id', url: 'https://happy-animal-123.convex.cloud/api/storage/some-storage-id' }],
    price: 42,
    reference: 'reference B',
    status: 'bought',
    updatedAt: '2025-07-16T13:42:26.000Z',
    ...data,
  }
}

function defaultQuery(name: string): unknown {
  if (name === 'items:health') return { schemaVersion: 1 }
  if (name === 'items:getByReference') return mockItemDoc()
  return []
}

function defaultMutation(name: string): unknown {
  if (name === 'items:create') return 'rec234'
  if (name === 'photos:generateUploadUrl') return 'https://happy-animal-123.convex.cloud/api/storage/upload?token=abc'
  if (name === 'photos:removeFiles') return []
  return undefined
}

const query = vi.fn<(name: string, args: unknown) => Promise<unknown>>()

const mutation = vi.fn<(name: string, args: unknown) => Promise<unknown>>()

const constructed = vi.fn((_url: string, _options: unknown) => undefined)

class ConvexHttpClient {
  private readonly mutationMock = mutation
  private readonly queryMock = query
  public constructor(url: string, options: unknown) {
    constructed(url, options)
  }
  public mutation(reference: FunctionReference<'mutation'>, args: unknown) {
    return this.mutationMock(getFunctionName(reference), args)
  }
  public query(reference: FunctionReference<'query'>, args: unknown) {
    return this.queryMock(getFunctionName(reference), args)
  }
}

function reset() {
  query.mockReset()
  query.mockImplementation(async (name: string) => {
    await Promise.resolve()
    return defaultQuery(name)
  })
  mutation.mockReset()
  mutation.mockImplementation(async (name: string) => {
    await Promise.resolve()
    return defaultMutation(name)
  })
  constructed.mockClear()
}

reset()

export const convexMock = {
  browser: { ConvexHttpClient },
  constructed,
  mutation,
  query,
  reset,
}
