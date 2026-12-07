import path from 'node:path'
import { invariant } from 'es-toolkit'
import { Result } from 'shuutils'
import { toKey as backendToKey } from '../../convex/helpers'
import {
  type BackupFile,
  type BackupItem,
  deploymentName,
  type ImportState,
  isExternalUrl,
  itemsToImport,
  parseOptions,
  type PhotoFile,
  resolvePhotos,
  stateForDeployment,
  toImportDoc,
  toJsonl,
  toKey,
  uploadPhotos,
} from './import-backup.utils.ts'

function backupItem(data: Partial<BackupItem> = {}): BackupItem {
  return {
    $createdAt: '2025-02-09T23:51:44.371+00:00',
    $id: 'x13-anti-spy',
    $updatedAt: '2025-03-01T10:00:00.000+00:00',
    barcode: '',
    box: 'H (hardware)',
    brand: 'Temu',
    details: 'infrared',
    drawer: 1,
    isPrinted: true,
    name: 'Anti spy detector',
    photos: ['x13-anti-spy-photo-0-webp'],
    price: 10,
    reference: 'x13-anti-spy',
    status: 'bought',
    ...data,
  }
}

const files: BackupFile[] = [
  { $id: 'x13-anti-spy-photo-0-webp', mimeType: 'image/webp', name: 'x13-anti-spy_photo-0.webp' },
  { $id: 'slash-photo', mimeType: 'image/jpeg', name: 'shelf/a_photo-0.jpg' },
  { $id: 'lost-photo', mimeType: 'image/jpeg', name: 'lost_photo-0.jpg' },
]

const pictureNames = new Set(['x13-anti-spy_photo-0.webp', 'shelf_a_photo-0.jpg'])

const requiredArgs = ['--items', 'backup/items.json', '--files', 'backup/files.json', '--pictures', 'backup/pictures']

describe('import-backup.utils', () => {
  it('toKey A matches the backend key', () => {
    for (const value of [' X13-Anti-Spy ', '', '  ', undefined]) expect(toKey(value)).toBe(backendToKey(value))
  })

  it('isExternalUrl A only http and https urls', () => {
    expect(isExternalUrl('https://shop.com/a.jpg')).toBe(true)
    expect(isExternalUrl('http://shop.com/a.jpg')).toBe(true)
    expect(isExternalUrl('x13-anti-spy-photo-0-webp')).toBe(false)
  })

  it('deploymentName A keeps the name only', () => {
    expect(deploymentName('https://happy-animal-123.convex.cloud')).toBe('happy-animal-123')
    expect(deploymentName('https://happy-animal-123.convex.cloud/')).toBe('happy-animal-123')
    expect(deploymentName('https://example.com')).toBe('')
  })

  it('parseOptions A dry run with defaults', () => {
    const result = parseOptions(requiredArgs)
    expect(result.ok).toBe(true)
    invariant(result.ok, 'options should parse')
    expect(result.value).toStrictEqual({ files: 'backup/files.json', isApply: false, isHelp: false, items: 'backup/items.json', out: '.', pictures: 'backup/pictures', url: '' })
  })

  it('parseOptions B url from the env, apply and out', () => {
    const result = parseOptions([...requiredArgs, '--apply', '--out', 'import'], { CONVEX_URL: ' https://happy-animal-123.convex.cloud ' })
    invariant(result.ok, 'options should parse')
    expect(result.value.url).toBe('https://happy-animal-123.convex.cloud')
    expect(result.value.isApply).toBe(true)
    expect(result.value.out).toBe('import')
  })

  it('parseOptions C the url flag wins over the env', () => {
    const result = parseOptions([...requiredArgs, '--url', 'https://other-animal-456.convex.cloud'], { CONVEX_URL: 'https://happy-animal-123.convex.cloud' })
    invariant(result.ok, 'options should parse')
    expect(result.value.url).toBe('https://other-animal-456.convex.cloud')
  })

  it('parseOptions C bis ignores the separator pnpm passes through', () => {
    const result = parseOptions(['--', ...requiredArgs])
    invariant(result.ok, 'options should parse')
    expect(result.value.items).toBe('backup/items.json')
  })

  it('parseOptions D help needs nothing else', () => {
    const result = parseOptions(['--help'])
    invariant(result.ok, 'options should parse')
    expect(result.value.isHelp).toBe(true)
  })

  it('parseOptions E errors say how to fix them', () => {
    const unknown = parseOptions(['--nope'])
    invariant(!unknown.ok, 'an unknown option should fail')
    expect(unknown.error).toContain("Unknown option '--nope'")
    expect(unknown.error).toContain('run with --help to see the options')
    expect(parseOptions(['--items', 'a.json'])).toStrictEqual(Result.error('--items, --files and --pictures are required, run with --help to see the options'))
    expect(parseOptions([...requiredArgs, '--url', 'http://127.0.0.1:3210'])).toStrictEqual(Result.error('--url must look like https://happy-animal-123.convex.cloud'))
    expect(parseOptions([...requiredArgs, '--apply'])).toStrictEqual(Result.error('--apply needs the deployment url, pass --url or set CONVEX_URL'))
  })

  it('parseOptions F never writes inside the backup folder', () => {
    const refused = Result.error('--out must not be inside the backup folder, the backup is never modified')
    expect(parseOptions([...requiredArgs, '--out', 'backup'])).toStrictEqual(refused)
    expect(parseOptions([...requiredArgs, '--out', 'backup/pictures/sub'])).toStrictEqual(refused)
    expect(parseOptions([...requiredArgs, '--out', path.resolve('backup-out')]).ok).toBe(true)
  })

  it('resolvePhotos A found, slash in the name, external url, shared ref', () => {
    const items = [backupItem(), backupItem({ $id: 'shelf', photos: ['slash-photo', 'https://shop.com/a.jpg'] }), backupItem({ $id: 'twin', photos: ['x13-anti-spy-photo-0-webp'] })]
    const { resolved, unresolved } = resolvePhotos(items, files, pictureNames)
    expect(unresolved).toStrictEqual([])
    expect([...resolved.entries()]).toStrictEqual([
      ['x13-anti-spy-photo-0-webp', { fileName: 'x13-anti-spy_photo-0.webp', mimeType: 'image/webp' }],
      ['slash-photo', { fileName: 'shelf_a_photo-0.jpg', mimeType: 'image/jpeg' }],
    ])
  })

  it('resolvePhotos B missing from the files json or from the pictures folder', () => {
    const items = [backupItem({ photos: ['unknown-ref', 'lost-photo'] })]
    const { resolved, unresolved } = resolvePhotos(items, files, pictureNames)
    expect(resolved.size).toBe(0)
    expect(unresolved).toStrictEqual([
      { itemId: 'x13-anti-spy', reason: 'missing from the files json', ref: 'unknown-ref' },
      { itemId: 'x13-anti-spy', reason: 'lost_photo-0.jpg missing from the pictures folder', ref: 'lost-photo' },
    ])
  })

  it('itemsToImport A skips the items already imported', () => {
    const items = [backupItem(), backupItem({ $id: 'other' })]
    expect(itemsToImport(items, [{ legacyId: 'x13-anti-spy', reference: 'x13-anti-spy' }, { reference: 'added-in-app' }]).map(item => item.$id)).toStrictEqual(['other'])
  })

  it('toImportDoc A full item with keys, iso dates and storage ids', () => {
    const doc = toImportDoc(backupItem({ barcode: ' 123ABC ', photos: ['x13-anti-spy-photo-0-webp', 'https://shop.com/a.jpg'] }), ref => `storage-of-${ref}`)
    expect(doc).toStrictEqual({
      barcode: ' 123ABC ',
      barcodeKey: '123abc',
      box: 'H (hardware)',
      brand: 'Temu',
      createdAt: '2025-02-09T23:51:44.371Z',
      details: 'infrared',
      drawer: 1,
      isPrinted: true,
      legacyId: 'x13-anti-spy',
      name: 'Anti spy detector',
      photos: ['storage-of-x13-anti-spy-photo-0-webp', 'https://shop.com/a.jpg'],
      price: 10,
      reference: 'x13-anti-spy',
      referenceKey: 'x13-anti-spy',
      status: 'bought',
      updatedAt: '2025-03-01T10:00:00.000Z',
    })
  })

  it('toImportDoc B empty optional fields are left out, updatedAt falls back to createdAt', () => {
    const doc = toImportDoc(backupItem({ $updatedAt: '', box: '', brand: '', details: '', drawer: undefined, photos: [], price: -1 }), ref => ref)
    expect(doc).toStrictEqual({
      createdAt: '2025-02-09T23:51:44.371Z',
      isPrinted: true,
      legacyId: 'x13-anti-spy',
      name: 'Anti spy detector',
      photos: [],
      reference: 'x13-anti-spy',
      referenceKey: 'x13-anti-spy',
      status: 'bought',
      updatedAt: '2025-02-09T23:51:44.371Z',
    })
  })

  it('toImportDoc C missing updatedAt, zero drawer and an empty reference, which the report blocks', () => {
    const doc = toImportDoc(backupItem({ $updatedAt: undefined, barcode: undefined, drawer: 0, price: undefined, reference: ' ' }), ref => ref)
    expect(doc.updatedAt).toBe(doc.createdAt)
    expect(doc).not.toHaveProperty('drawer')
    expect(doc).not.toHaveProperty('price')
    expect(doc).not.toHaveProperty('barcodeKey')
    expect(doc.referenceKey).toBe('')
  })

  it('toJsonl A one json document per line', () => {
    expect(toJsonl([{ count: 1 }, { name: 'two' }])).toBe('{"count":1}\n{"name":"two"}\n')
    expect(toJsonl([])).toBe('')
  })

  it('uploadPhotos A uploads sequentially, saves the state after each upload and reuses earlier uploads', async () => {
    const photos = new Map<string, PhotoFile>([
      ['ref-a', { fileName: 'a.jpg', mimeType: 'image/jpeg' }],
      ['ref-b', { fileName: 'b.webp', mimeType: 'image/webp' }],
      ['ref-c', { fileName: 'c.jpg', mimeType: 'image/jpeg' }],
    ])
    const state: ImportState = { deployment: 'dev', uploads: { 'b.webp': 'storage-b' } }
    const calls: string[] = []
    const deps = {
      readPicture: vi.fn<(fileName: string) => Promise<Uint8Array>>(async fileName => {
        await Promise.resolve()
        calls.push(`read ${fileName}`)
        return new Uint8Array([1])
      }),
      saveState: vi.fn<(saved: ImportState) => Promise<void>>(async saved => {
        await Promise.resolve()
        calls.push(`save ${Object.keys(saved.uploads).length}`)
      }),
      upload: vi.fn<(bytes: Uint8Array, mimeType: string) => Promise<string>>(async (_bytes, mimeType) => {
        await Promise.resolve()
        calls.push(`upload ${mimeType}`)
        return `storage-${calls.length}`
      }),
    }
    const storageIds = await uploadPhotos(photos, state, deps)
    expect(calls).toStrictEqual(['read a.jpg', 'upload image/jpeg', 'save 2', 'read c.jpg', 'upload image/jpeg', 'save 3'])
    expect([...storageIds.entries()]).toStrictEqual([
      ['ref-a', 'storage-2'],
      ['ref-b', 'storage-b'],
      ['ref-c', 'storage-5'],
    ])
    expect(state.uploads).toStrictEqual({ 'a.jpg': 'storage-2', 'b.webp': 'storage-b', 'c.jpg': 'storage-5' })
  })

  it('uploadPhotos B a failed upload stops the run, the state keeps what was uploaded before', async () => {
    const photos = new Map<string, PhotoFile>([
      ['ref-a', { fileName: 'a.jpg', mimeType: 'image/jpeg' }],
      ['ref-b', { fileName: 'b.jpg', mimeType: 'image/jpeg' }],
    ])
    const state: ImportState = { deployment: 'dev', uploads: {} }
    const upload = vi.fn<(bytes: Uint8Array, mimeType: string) => Promise<string>>()
    upload.mockResolvedValueOnce('storage-a').mockRejectedValueOnce(new Error('photo upload failed with status 500'))
    const deps = { readPicture: () => Promise.resolve(new Uint8Array([1])), saveState: () => Promise.resolve(), upload }
    await expect(uploadPhotos(photos, state, deps)).rejects.toThrow('photo upload failed with status 500')
    expect(state.uploads).toStrictEqual({ 'a.jpg': 'storage-a' })
  })
})

describe('stateForDeployment', () => {
  it('stateForDeployment A keeps the uploads of the same deployment', () => {
    const saved: ImportState = { deployment: 'dev', uploads: { 'a.jpg': 'storage-a' } }
    expect(stateForDeployment(saved, 'dev')).toBe(saved)
  })

  it('stateForDeployment B drops the uploads of another deployment or of no state', () => {
    const saved: ImportState = { deployment: 'dev', uploads: { 'a.jpg': 'storage-a' } }
    expect(stateForDeployment(saved, 'prod')).toStrictEqual({ deployment: 'prod', uploads: {} })
    expect(stateForDeployment(undefined, 'prod')).toStrictEqual({ deployment: 'prod', uploads: {} })
  })
})
