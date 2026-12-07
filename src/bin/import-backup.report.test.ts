import { applyBlockers, buildReport, checkParity, findCollisions, findInvalidItems, parityLines, summaryLines } from './import-backup.report.ts'
import type { BackupItem } from './import-backup.utils.ts'

function backupItem(data: Partial<BackupItem> = {}): BackupItem {
  return { $createdAt: '2025-02-09T23:51:44.371+00:00', $id: 'x13', barcode: '', isPrinted: true, name: 'Anti spy detector', photos: [], reference: 'X13', status: 'bought', ...data }
}

const emptyReportParts = { collisions: [], deployment: '', invalid: [], items: [backupItem()], toImport: [backupItem()], unresolved: [] }

describe('import-backup.report', () => {
  it('findInvalidItems A lists what the backend would refuse', () => {
    const items = [
      backupItem(),
      backupItem({ $id: 'no-name', name: ' ' }),
      backupItem({ $id: 'no-ref', reference: ' ' }),
      backupItem({ $id: 'bad-status', status: 'sold' as BackupItem['status'] }),
      backupItem({ $id: 'many-photos', photos: Array.from({ length: 21 }, (_unused, index) => `photo-${index}`) }),
    ]
    expect(findInvalidItems(items)).toStrictEqual([
      { itemId: 'no-name', reason: 'name is empty' },
      { itemId: 'no-ref', reason: 'reference is empty' },
      { itemId: 'bad-status', reason: 'unknown status "sold"' },
      { itemId: 'many-photos', reason: 'more than 20 photos' },
    ])
  })

  it('findCollisions A none when every key is unique', () => {
    expect(findCollisions([backupItem(), backupItem({ $id: 'x14', barcode: '123', reference: 'X14' })])).toStrictEqual([])
  })

  it('findCollisions B case-insensitive inside the backup and with the deployment', () => {
    const items = [backupItem({ barcode: 'ABC' }), backupItem({ $id: 'x13-bis', barcode: ' abc ', reference: 'x13 ' }), backupItem({ $id: 'x20', reference: 'IN-APP' })]
    expect(findCollisions(items, [{ barcode: '', reference: 'in-app' }])).toStrictEqual([
      { field: 'reference', ids: ['deployment item in-app', 'x20'], key: 'in-app' },
      { field: 'reference', ids: ['x13', 'x13-bis'], key: 'x13' },
      { field: 'barcode', ids: ['x13', 'x13-bis'], key: 'abc' },
    ])
  })

  it('findCollisions C keys holding a colon', () => {
    expect(findCollisions([backupItem({ reference: 'a:b' }), backupItem({ $id: 'x14', reference: 'A:B' })])).toStrictEqual([{ field: 'reference', ids: ['x13', 'x14'], key: 'a:b' }])
  })

  it('checkParity A counts, missing items and duplicates', () => {
    const items = [backupItem(), backupItem({ $id: 'x14' }), backupItem({ $id: 'x15' })]
    const existing = [{ legacyId: 'x13', reference: 'X13' }, { legacyId: 'x13', reference: 'X13' }, { legacyId: 'x14', reference: 'X14' }, { reference: 'added-in-app' }]
    expect(checkParity(items, existing)).toStrictEqual({ backupCount: 3, deploymentCount: 4, duplicates: ['x13'], missing: ['x15'] })
  })

  it('parityLines A parity ok', () => {
    expect(parityLines({ backupCount: 2, deploymentCount: 2, duplicates: [], missing: [] })).toStrictEqual(['parity: 2 items in the backup, 2 in the deployment', 'parity ok'])
  })

  it('parityLines B missing items and duplicates with the dedupe command', () => {
    expect(parityLines({ backupCount: 3, deploymentCount: 4, duplicates: ['x13'], missing: ['x15'] })).toStrictEqual([
      'parity: 3 items in the backup, 4 in the deployment',
      'missing from the deployment (1): x15',
      'imported more than once (1): x13',
      'remove the extra copies with: npx convex run --prod items:dedupeByLegacyId',
    ])
  })

  it('buildReport A never holds the deployment url', () => {
    const report = buildReport({ ...emptyReportParts, deployment: 'https://happy-animal-123.convex.cloud', parity: { backupCount: 1, deploymentCount: 1, duplicates: [], missing: [] } })
    expect(report.deployment).toBe('happy-animal-123')
    expect(JSON.stringify(report)).not.toContain('https://')
    expect(summaryLines(report, '/tmp/out/import-report.json').join('\n')).not.toContain('https://')
  })

  it('applyBlockers A nothing blocks a clean report', () => {
    expect(applyBlockers(buildReport(emptyReportParts))).toStrictEqual([])
  })

  it('applyBlockers B every issue blocks', () => {
    const report = buildReport({
      ...emptyReportParts,
      collisions: [{ field: 'reference', ids: ['a', 'b'], key: 'x' }],
      invalid: [{ itemId: 'a', reason: 'name is empty' }],
      unresolved: [{ itemId: 'a', reason: 'missing from the files json', ref: 'r' }],
    })
    expect(applyBlockers(report)).toStrictEqual(['1 photo refs are unresolved', '1 items would be refused by the backend', '1 references or barcodes are used twice'])
  })

  it('summaryLines A dry run without deployment', () => {
    expect(summaryLines(buildReport(emptyReportParts), '/tmp/out/import-report.json')).toStrictEqual([
      'deployment: none, dry run without parity check',
      'backup items: 1, to import: 1',
      'unresolved photos: 0, invalid items: 0, collisions: 0',
      'report written to import-report.json',
    ])
  })

  it('summaryLines B with the parity check', () => {
    const report = buildReport({ ...emptyReportParts, deployment: 'https://happy-animal-123.convex.cloud', parity: { backupCount: 1, deploymentCount: 1, duplicates: [], missing: [] } })
    expect(summaryLines(report, 'import-report.json')).toStrictEqual([
      'deployment: happy-animal-123',
      'backup items: 1, to import: 1',
      'unresolved photos: 0, invalid items: 0, collisions: 0',
      'report written to import-report.json',
      'parity: 1 items in the backup, 1 in the deployment',
      'parity ok',
    ])
  })
})
