// Imports the Appwrite backup into a Convex deployment, run `node src/bin/import-backup.ts --help` for the options
// the logic lives in import-backup.utils.ts and import-backup.report.ts, this file only reads, writes and talks to the deployment
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ConvexHttpClient } from 'convex/browser'
import { invariant } from 'es-toolkit'
import { api } from '../../convex/_generated/api.js'
import { applyBlockers, buildReport, checkParity, findCollisions, findInvalidItems, type Report, summaryLines } from './import-backup.report.ts'
import {
  type BackupFile,
  type BackupItem,
  type DeploymentItem,
  deploymentName,
  helpText,
  type ImportOptions,
  type ImportState,
  itemsToImport,
  parseOptions,
  type PhotoFile,
  resolvePhotos,
  stateForDeployment,
  toImportDoc,
  toJsonl,
  uploadPhotos,
} from './import-backup.utils.ts'

const jsonIndent = 2

// process.argv starts with the node binary and the script path
const firstArgIndex = 2

async function readJson<Type>(file: string) {
  return JSON.parse(await readFile(file, 'utf8')) as Type
}

async function writeJson(file: string, data: unknown) {
  await writeFile(file, `${JSON.stringify(data, undefined, jsonIndent)}\n`)
}

async function readState(file: string, deployment: string): Promise<ImportState> {
  try {
    return stateForDeployment(await readJson<ImportState>(file), deployment)
  } catch {
    // no state yet, this is the first run
    return stateForDeployment(undefined, deployment)
  }
}

async function uploadBytes(client: ConvexHttpClient, bytes: Uint8Array, mimeType: string) {
  const uploadUrl = await client.mutation(api.photos.generateUploadUrl, {})
  const response = await fetch(uploadUrl, { body: new Blob([new Uint8Array(bytes)], { type: mimeType }), headers: { 'Content-Type': mimeType }, method: 'POST' })
  if (!response.ok) throw new Error(`photo upload failed with status ${response.status}`)
  const { storageId } = (await response.json()) as { storageId: string }
  return storageId
}

type Analysis = Readonly<{ report: Report; resolved: Map<string, PhotoFile>; toImport: BackupItem[] }>

async function analyse(options: ImportOptions, client: ConvexHttpClient | undefined): Promise<Analysis> {
  const [items, files, pictures] = await Promise.all([readJson<BackupItem[]>(options.items), readJson<BackupFile[]>(options.files), readdir(options.pictures)])
  const existing: DeploymentItem[] = client === undefined ? [] : await client.query(api.items.list, {})
  const toImport = itemsToImport(items, existing)
  const { resolved, unresolved } = resolvePhotos(toImport, files, new Set(pictures))
  const parity = existing.length > 0 ? checkParity(items, existing) : undefined
  const report = buildReport({ collisions: findCollisions(toImport, existing), deployment: options.url, invalid: findInvalidItems(toImport), items, parity, toImport, unresolved })
  const reportFile = path.join(options.out, 'import-report.json')
  await writeJson(reportFile, report)
  for (const line of summaryLines(report, reportFile)) console.log(line)
  return { report, resolved, toImport }
}

async function apply(options: ImportOptions, client: ConvexHttpClient, { report, resolved, toImport }: Analysis) {
  const blockers = applyBlockers(report)
  if (blockers.length > 0) throw new Error(`--apply refused: ${blockers.join(', ')}; fix them in the backup, see import-report.json`)
  if (toImport.length === 0) {
    console.log('nothing to import, every backup item is already in the deployment')
    return
  }
  const stateFile = path.join(options.out, 'import-state.json')
  const storageIds = await uploadPhotos(resolved, await readState(stateFile, deploymentName(options.url)), {
    readPicture: fileName => readFile(path.join(options.pictures, fileName)),
    saveState: state => writeJson(stateFile, state),
    upload: (bytes, mimeType) => uploadBytes(client, bytes, mimeType),
  })
  const docs = toImport.map(item =>
    toImportDoc(item, ref => {
      const storageId = storageIds.get(ref)
      invariant(storageId !== undefined, `photo ${ref} was not uploaded`)
      return storageId
    }),
  )
  await writeFile(path.join(options.out, 'items.jsonl'), toJsonl(docs))
  console.log(`${docs.length} items written to items.jsonl, ${storageIds.size} photos uploaded or reused`)
  console.log('next: npx convex import --prod --table items --append items.jsonl, then run this dry run again to check the parity')
}

async function run(options: ImportOptions) {
  if (options.isHelp) {
    console.log(helpText)
    return
  }
  const client = options.url === '' ? undefined : new ConvexHttpClient(options.url, { logger: false })
  const analysis = await analyse(options, client)
  if (!options.isApply) return
  invariant(client !== undefined, '--apply always has a deployment url')
  await apply(options, client, analysis)
}

const parsed = parseOptions(process.argv.slice(firstArgIndex), process.env)
if (parsed.ok)
  try {
    await run(parsed.value)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const { url } = parsed.value
    // the deployment url never ends up in the output, only its name
    const named = url === '' ? message : message.replaceAll(url, deploymentName(url))
    console.error(`import failed: ${named.replaceAll(/https:\/\/\S+/gu, '<url>')}`)
    process.exitCode = 1
  }
else {
  console.error(`import failed: ${parsed.error}`)
  process.exitCode = 1
}
