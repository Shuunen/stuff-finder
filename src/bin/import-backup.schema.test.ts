// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { api } from '../../convex/_generated/api'
import schema from '../../convex/schema'
import { toImportDoc } from './import-backup.utils.ts'

const modules = import.meta.glob('../../convex/**/*.ts')

describe('import-backup schema', () => {
  it('toImportDoc A documents are accepted by the schema and read back by the app query', async () => {
    const backend = convexTest(schema, modules)
    const full = toImportDoc(
      {
        $createdAt: '2025-02-09T23:51:44.371+00:00',
        $id: 'x13',
        $updatedAt: '',
        barcode: '123',
        box: 'H (hardware)',
        brand: 'Temu',
        details: 'infrared',
        drawer: 1,
        isPrinted: true,
        name: 'Anti spy detector',
        photos: ['https://shop.com/a.jpg'],
        price: 10,
        reference: 'X13',
        status: 'bought',
      },
      ref => ref,
    )
    const minimal = toImportDoc({ $createdAt: '2025-02-10T00:00:00.000+00:00', $id: 'x14', isPrinted: false, name: 'Cable', photos: [], reference: 'x14', status: 'to-give' }, ref => ref)
    await backend.run(async ctx => {
      await ctx.db.insert('items', full)
      await ctx.db.insert('items', minimal)
    })
    const items = await backend.query(api.items.list, {})
    expect(items.map(item => [item.legacyId, item.reference, item.photos])).toStrictEqual([
      ['x13', 'X13', [{ ref: 'https://shop.com/a.jpg', url: 'https://shop.com/a.jpg' }]],
      ['x14', 'x14', []],
    ])
    await expect(backend.query(api.items.getByReference, { reference: 'x13' })).resolves.toMatchObject({ legacyId: 'x13' })
  })
})
