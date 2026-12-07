import type { ConvexHttpClient } from 'convex/browser'
import { Result } from 'shuutils'
import { api } from '../../convex/_generated/api'
import { logger } from '../utils/logger.utils'
import { state } from '../utils/state.utils'

/**
 * Bumped together with `schemaVersion` in `convex/helpers.ts` when the backend contract changes
 */
export const expectedSchemaVersion = 1

const requestTimeoutMs = 10_000

/**
 * A fetch that gives up after 10 seconds, so a dead deployment never hangs the app
 * @param input the request url
 * @param init the request options
 * @returns the response
 */
export async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}) {
  const controller = new globalThis.AbortController()
  const timer = setTimeout(() => {
    controller.abort()
  }, requestTimeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

let cached: { client: ConvexHttpClient; url: string } | undefined = undefined

/**
 * Gives the Convex client of a deployment, loaded on first use so the convex package stays out of the main bundle
 * @param url the deployment url, never logged
 * @returns the client
 */
export async function getConvexClient(url = state.credentials.convexUrl) {
  if (cached?.url === url) return cached.client
  const { ConvexHttpClient: Client } = await import('convex/browser')
  const client = new Client(url, { fetch: fetchWithTimeout, logger: false })
  cached = { client, url }
  return client
}

export function resetConvexClient() {
  cached = undefined
}

/**
 * Checks that a url points to a Stuff Finder deployment running the expected schema
 * @param url the deployment url to check
 * @returns the schema version, or an error message for the user
 */
export async function checkConvexUrl(url: string) {
  try {
    const client = await getConvexClient(url)
    const { schemaVersion } = await client.query(api.items.health, {})
    if (schemaVersion < expectedSchemaVersion) return Result.error('This deployment runs an older schema, redeploy the convex/ folder from this repo')
    if (schemaVersion > expectedSchemaVersion) return Result.error('This deployment runs a newer schema, update the app')
    return Result.ok(schemaVersion)
  } catch (error) {
    logger.warn('checkConvexUrl failed', error)
    return Result.error("This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder")
  }
}
