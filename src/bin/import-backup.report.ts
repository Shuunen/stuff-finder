import path from 'node:path'
import { type BackupItem, type DeploymentItem, deploymentName, type resolvePhotos, toKey } from './import-backup.utils.ts'

const itemStatuses = new Set<string>(['bought', 'for-sell', 'lost', 'to-give'])

const photosMaxCount = 20

/**
 * Lists the items the backend would refuse, since `npx convex import` bypasses its checks
 * @param items the backup items
 * @returns the invalid items with the reason
 */
export function findInvalidItems(items: BackupItem[]) {
  const invalid: Array<{ itemId: string; reason: string }> = []
  for (const item of items)
    if (item.name.trim() === '') invalid.push({ itemId: item.$id, reason: 'name is empty' })
    else if (toKey(item.reference) === undefined) invalid.push({ itemId: item.$id, reason: 'reference is empty' })
    else if (!itemStatuses.has(item.status)) invalid.push({ itemId: item.$id, reason: `unknown status "${item.status}"` })
    else if (item.photos.length > photosMaxCount) invalid.push({ itemId: item.$id, reason: `more than ${photosMaxCount} photos` })
  return invalid
}

/**
 * Finds the references and barcodes used twice, case-insensitive, inside the backup or with the deployment items
 * @param items the backup items to import
 * @param existing the items already in the deployment
 * @returns the collisions, each with the ids or references sharing the key
 */
export function findCollisions(items: BackupItem[], existing: DeploymentItem[] = []) {
  const owners = new Map<string, string[]>()
  function add(field: string, key: string | undefined, owner: string) {
    if (key === undefined) return
    const id = `${field}:${key}`
    owners.set(id, [...(owners.get(id) ?? []), owner])
  }
  for (const item of existing) {
    add('reference', toKey(item.reference), `deployment item ${item.reference}`)
    add('barcode', toKey(item.barcode), `deployment item ${item.reference}`)
  }
  for (const item of items) {
    add('reference', toKey(item.reference), item.$id)
    add('barcode', toKey(item.barcode), item.$id)
  }
  return [...owners.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([id, ids]) => {
      const [field = '', ...keyParts] = id.split(':')
      return { field, ids, key: keyParts.join(':') }
    })
}

/**
 * Compares the backup with the deployment once ingested
 * @param items the backup items
 * @param existing the items in the deployment
 * @returns the counts, the backup items missing from the deployment and the legacy ids found more than once
 */
export function checkParity(items: BackupItem[], existing: DeploymentItem[]) {
  const counts = new Map<string, number>()
  for (const item of existing) if (item.legacyId !== undefined) counts.set(item.legacyId, (counts.get(item.legacyId) ?? 0) + 1)
  return {
    backupCount: items.length,
    deploymentCount: existing.length,
    duplicates: [...counts.entries()].filter(([, count]) => count > 1).map(([legacyId]) => legacyId),
    missing: items.filter(item => !counts.has(item.$id)).map(item => item.$id),
  }
}

export type Parity = ReturnType<typeof checkParity>

/**
 * Explains the parity check in a few lines
 * @param parity the parity check result
 * @returns the lines to print
 */
export function parityLines(parity: Parity) {
  const lines = [`parity: ${parity.backupCount} items in the backup, ${parity.deploymentCount} in the deployment`]
  if (parity.missing.length > 0) lines.push(`missing from the deployment (${parity.missing.length}): ${parity.missing.join(', ')}`)
  if (parity.duplicates.length > 0) lines.push(`imported more than once (${parity.duplicates.length}): ${parity.duplicates.join(', ')}`, 'remove the extra copies with: npx convex run --prod items:dedupeByLegacyId')
  if (parity.missing.length === 0 && parity.duplicates.length === 0) lines.push('parity ok')
  return lines
}

/**
 * Builds the report written by every run, never with the deployment url
 * @param data the report parts
 * @param data.collisions the references and barcodes used twice
 * @param data.deployment the deployment url, only its name is kept
 * @param data.invalid the items the backend would refuse
 * @param data.items the backup items
 * @param data.toImport the items not in the deployment yet
 * @param data.unresolved the photo refs without a file
 * @param data.parity the parity check, when a deployment url is given
 * @returns the report
 */
export function buildReport(
  data: Readonly<{
    collisions: ReturnType<typeof findCollisions>
    deployment: string
    invalid: ReturnType<typeof findInvalidItems>
    items: BackupItem[]
    parity?: Parity
    toImport: BackupItem[]
    unresolved: ReturnType<typeof resolvePhotos>['unresolved']
  }>,
) {
  return {
    backupCount: data.items.length,
    collisions: data.collisions,
    deployment: data.deployment === '' ? undefined : deploymentName(data.deployment),
    invalid: data.invalid,
    parity: data.parity,
    toImportCount: data.toImport.length,
    unresolved: data.unresolved,
  }
}

export type Report = ReturnType<typeof buildReport>

/**
 * Tells why --apply must not run, the issues are fixed in the backup first
 * @param report the report of this run
 * @returns the blocking issues, empty when the import can run
 */
export function applyBlockers(report: Report) {
  const blockers: string[] = []
  if (report.unresolved.length > 0) blockers.push(`${report.unresolved.length} photo refs are unresolved`)
  if (report.invalid.length > 0) blockers.push(`${report.invalid.length} items would be refused by the backend`)
  if (report.collisions.length > 0) blockers.push(`${report.collisions.length} references or barcodes are used twice`)
  return blockers
}

/**
 * Sums up a run in a few lines, never with the deployment url
 * @param report the report of this run
 * @param outFile the report file path
 * @returns the lines to print
 */
export function summaryLines(report: Report, outFile: string) {
  return [
    `deployment: ${report.deployment ?? 'none, dry run without parity check'}`,
    `backup items: ${report.backupCount}, to import: ${report.toImportCount}`,
    `unresolved photos: ${report.unresolved.length}, invalid items: ${report.invalid.length}, collisions: ${report.collisions.length}`,
    `report written to ${path.basename(outFile)}`,
    ...(report.parity === undefined ? [] : parityLines(report.parity)),
  ]
}
