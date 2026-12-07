import path from 'node:path'
import { parseArgs } from 'node:util'
import { invariant } from 'es-toolkit'
import { Result } from 'shuutils'

/** An item as exported from Appwrite, only the fields the import reads */
export type BackupItem = {
  $createdAt: string
  $id: string
  $updatedAt?: string
  barcode?: string
  box?: string
  brand?: string
  details?: string
  drawer?: number
  isPrinted: boolean
  name: string
  photos: string[]
  price?: number
  reference: string
  /** checked by findInvalidItems, the json is not trusted */
  status: 'bought' | 'for-sell' | 'lost' | 'to-give'
}

/** A file record as exported from the Appwrite bucket */
export type BackupFile = {
  $id: string
  mimeType: string
  name: string
}

/** An item already stored in the deployment, as `items:list` gives it */
export type DeploymentItem = {
  barcode?: string
  legacyId?: string
  reference: string
}

export type ImportOptions = {
  files: string
  isApply: boolean
  isHelp: boolean
  items: string
  out: string
  pictures: string
  url: string
}

export type PhotoFile = {
  fileName: string
  mimeType: string
}

export type ImportState = {
  deployment: string
  uploads: Record<string, string>
}

/**
 * Keeps the uploads of a previous run only when they went to the same deployment, storage ids are not valid in another one
 * @param saved the state read from the disk, if any
 * @param deployment the deployment name of this run, never the url
 * @returns the state to resume from
 */
export function stateForDeployment(saved: ImportState | undefined, deployment: string): ImportState {
  if (saved?.deployment === deployment) return saved
  return { deployment, uploads: {} }
}

const externalUrlRegex = /^https?:\/\//u

const deploymentUrlRegex = /^https:\/\/(?<name>[a-z0-9-]+)\.convex\.cloud\/?$/u

export const helpText = `Imports the Appwrite backup into a Convex deployment, dry run by default

Usage: node src/bin/import-backup.ts --items <file> --files <file> --pictures <dir> [--url <url>] [--apply] [--out <dir>]

  --items     the items json exported from Appwrite
  --files     the files json exported from the Appwrite bucket
  --pictures  the folder holding the downloaded photos
  --url       the deployment url, or the CONVEX_URL env variable; needed by --apply, optional for the dry run parity check
  --apply     uploads the photos and writes items.jsonl, refused while the report lists issues
  --out       where import-report.json, import-state.json and items.jsonl are written, default the current folder, never the backup folder
  --help      shows this help

Then ingest with: npx convex import --prod --table items --append items.jsonl`

/**
 * Case-insensitive key, the same as the backend uses to enforce uniqueness
 * @param value the reference or barcode
 * @returns the trimmed lower-case value, or undefined when empty
 */
export function toKey(value?: string) {
  const key = value?.trim().toLowerCase() ?? ''
  return key === '' ? undefined : key
}

export function isExternalUrl(ref: string) {
  return externalUrlRegex.test(ref)
}

/**
 * Gives the deployment name, the only part of the url the script ever prints or writes
 * @param url the deployment url
 * @returns the name, like happy-animal-123
 */
export function deploymentName(url: string) {
  return deploymentUrlRegex.exec(url)?.groups?.name ?? ''
}

function isInside(folder: string, target: string) {
  const parent = path.resolve(folder)
  const child = path.resolve(target)
  return child === parent || child.startsWith(`${parent}${path.sep}`)
}

function readArgs(argv: string[]) {
  try {
    return Result.ok(
      parseArgs({
        args: argv,
        options: {
          apply: { default: false, type: 'boolean' },
          files: { type: 'string' },
          help: { default: false, type: 'boolean' },
          items: { type: 'string' },
          out: { default: '.', type: 'string' },
          pictures: { type: 'string' },
          url: { type: 'string' },
        },
        strict: true,
      }),
    )
  } catch (error) {
    invariant(error instanceof Error, 'parseArgs only throws errors')
    return Result.error(error.message)
  }
}

/**
 * Reads the command line options
 * @param argv the arguments, without node and the script path
 * @param env the environment variables
 * @returns the options, or what is wrong and how to fix it
 */
export function parseOptions(argv: string[], env: Record<string, string | undefined> = {}) {
  // pnpm passes the `--` of `pnpm run import:backup -- --items ...` through, it is not an option
  const parsed = readArgs(argv[0] === '--' ? argv.slice(1) : argv)
  if (!parsed.ok) return Result.error(`${parsed.error}, run with --help to see the options`)
  const { values } = parsed.value
  const options: ImportOptions = { files: values.files ?? '', isApply: values.apply, isHelp: values.help, items: values.items ?? '', out: values.out, pictures: values.pictures ?? '', url: (values.url ?? env.CONVEX_URL ?? '').trim() }
  if (options.isHelp) return Result.ok(options)
  if (options.items === '' || options.files === '' || options.pictures === '') return Result.error('--items, --files and --pictures are required, run with --help to see the options')
  if (options.url !== '' && deploymentName(options.url) === '') return Result.error('--url must look like https://happy-animal-123.convex.cloud')
  if (options.isApply && options.url === '') return Result.error('--apply needs the deployment url, pass --url or set CONVEX_URL')
  const backupFolders = [path.dirname(path.resolve(options.items)), path.dirname(path.resolve(options.files)), path.resolve(options.pictures)]
  if (backupFolders.some(folder => isInside(folder, options.out))) return Result.error('--out must not be inside the backup folder, the backup is never modified')
  return Result.ok(options)
}

/**
 * Resolves each photo ref of the backup to a file of the pictures folder
 * @param items the backup items
 * @param files the backup file records
 * @param pictureNames the names of the files in the pictures folder
 * @returns the file of each resolved ref, and the refs that could not be resolved
 */
export function resolvePhotos(items: BackupItem[], files: BackupFile[], pictureNames: Set<string>) {
  const filesById = new Map(files.map(file => [file.$id, file]))
  const resolved = new Map<string, PhotoFile>()
  const unresolved: Array<{ itemId: string; reason: string; ref: string }> = []
  for (const item of items)
    for (const ref of item.photos) {
      if (isExternalUrl(ref) || resolved.has(ref)) continue
      const file = filesById.get(ref)
      // the bucket allows slashes in names, the downloaded copies replaced them with underscores
      const fileName = file?.name.replaceAll('/', '_')
      if (file === undefined || fileName === undefined) unresolved.push({ itemId: item.$id, reason: 'missing from the files json', ref })
      else if (pictureNames.has(fileName)) resolved.set(ref, { fileName, mimeType: file.mimeType })
      else unresolved.push({ itemId: item.$id, reason: `${fileName} missing from the pictures folder`, ref })
    }
  return { resolved, unresolved }
}

/**
 * Keeps the backup items not imported yet, an item already in the deployment has its old id as legacyId
 * @param items the backup items
 * @param existing the items already in the deployment
 * @returns the items to import
 */
export function itemsToImport(items: BackupItem[], existing: DeploymentItem[]) {
  const legacyIds = new Set(existing.map(item => item.legacyId))
  return items.filter(item => !legacyIds.has(item.$id))
}

function toIso(date: string) {
  return new Date(date).toISOString()
}

function optionalText(field: string, value?: string) {
  return value === undefined || value === '' ? {} : { [field]: value }
}

/**
 * Builds the stored document of a backup item, with the keys the mutations would have written
 * @param item the backup item
 * @param photoRef gives the storage id of a resolved ref, external urls are kept as-is
 * @returns the document for items.jsonl
 */
export function toImportDoc(item: BackupItem, photoRef: (ref: string) => string) {
  const createdAt = toIso(item.$createdAt)
  const updatedAt = item.$updatedAt === undefined || item.$updatedAt === '' ? createdAt : toIso(item.$updatedAt)
  const barcodeKey = toKey(item.barcode)
  return {
    createdAt,
    isPrinted: item.isPrinted,
    legacyId: item.$id,
    name: item.name,
    photos: item.photos.map(ref => (isExternalUrl(ref) ? ref : photoRef(ref))),
    reference: item.reference,
    referenceKey: toKey(item.reference) ?? '',
    status: item.status,
    updatedAt,
    ...optionalText('barcode', item.barcode),
    ...(barcodeKey === undefined ? {} : { barcodeKey }),
    ...optionalText('box', item.box),
    ...optionalText('brand', item.brand),
    ...optionalText('details', item.details),
    ...(item.drawer !== undefined && item.drawer > 0 ? { drawer: item.drawer } : {}),
    ...(item.price !== undefined && item.price >= 0 ? { price: item.price } : {}),
  }
}

export function toJsonl(docs: unknown[]) {
  return docs.map(doc => `${JSON.stringify(doc)}\n`).join('')
}

type UploadDeps = Readonly<{
  readPicture: (fileName: string) => Promise<Uint8Array>
  saveState: (state: ImportState) => Promise<void>
  upload: (bytes: Uint8Array, mimeType: string) => Promise<string>
}>

/**
 * Uploads the photos one by one, a file used by several refs is uploaded once, a file already in the state is reused
 * @param photos the resolved photos to upload
 * @param state the state of a previous run, updated after each upload
 * @param deps the file and network access
 * @returns the storage id of each ref
 */
export async function uploadPhotos(photos: Map<string, PhotoFile>, state: ImportState, deps: UploadDeps) {
  const storageIds = new Map<string, string>()
  async function uploadOne(ref: string, photo: PhotoFile) {
    let storageId = state.uploads[photo.fileName]
    if (storageId === undefined) {
      storageId = await deps.upload(await deps.readPicture(photo.fileName), photo.mimeType)
      state.uploads[photo.fileName] = storageId
      await deps.saveState(state)
    }
    storageIds.set(ref, storageId)
  }
  const entries = [...photos]
  // sequential on purpose: the state is saved after each upload so an interrupted run resumes where it stopped
  async function uploadFrom(index: number): Promise<void> {
    const entry = entries[index]
    if (entry === undefined) return
    await uploadOne(...entry)
    await uploadFrom(index + 1)
  }
  await uploadFrom(0)
  return storageIds
}
