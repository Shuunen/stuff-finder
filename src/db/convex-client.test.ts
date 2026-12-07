import { Result } from 'shuutils'
import { schemaVersion } from '../../convex/helpers'
import { convexMock } from '../utils/database.mock'
import { logger } from '../utils/logger.utils'
import { checkConvexUrl, expectedSchemaVersion, fetchWithTimeout, getConvexClient, resetConvexClient } from './convex-client.utils'

// oxlint-disable-next-line vitest/prefer-import-in-mock
vi.mock('convex/browser', () => convexMock.browser)

const deploymentUrl = 'https://happy-animal-123.convex.cloud'

describe('convex-client.utils', () => {
  beforeEach(() => {
    resetConvexClient()
    convexMock.reset()
    logger.disable()
  })

  it('expectedSchemaVersion A matches the backend schema version', () => {
    expect(expectedSchemaVersion).toBe(schemaVersion)
  })

  it('getConvexClient A creates one client per url', async () => {
    const first = await getConvexClient(deploymentUrl)
    const second = await getConvexClient(deploymentUrl)
    const other = await getConvexClient('https://other-animal-456.convex.cloud')
    expect(first).toBe(second)
    expect(other).not.toBe(first)
    expect(convexMock.constructed).toHaveBeenCalledTimes(2)
    expect(convexMock.constructed).toHaveBeenCalledWith(deploymentUrl, { fetch: fetchWithTimeout, logger: false })
  })

  it('checkConvexUrl A expected schema', async () => {
    await expect(checkConvexUrl(deploymentUrl)).resolves.toStrictEqual(Result.ok(1))
  })

  it('checkConvexUrl B older schema', async () => {
    convexMock.query.mockResolvedValueOnce({ schemaVersion: 0 })
    const result = await checkConvexUrl(deploymentUrl)
    expect(result).toStrictEqual(Result.error('This deployment runs an older schema, redeploy the convex/ folder from this repo'))
  })

  it('checkConvexUrl C newer schema', async () => {
    convexMock.query.mockResolvedValueOnce({ schemaVersion: 2 })
    const result = await checkConvexUrl(deploymentUrl)
    expect(result).toStrictEqual(Result.error('This deployment runs a newer schema, update the app'))
  })

  it('checkConvexUrl D unreachable deployment', async () => {
    convexMock.query.mockRejectedValueOnce(new Error('not found'))
    const result = await checkConvexUrl(deploymentUrl)
    expect(result.ok).toBe(false)
  })

  it('fetchWithTimeout A passes an abort signal and the options', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('ok'))
    const response = await fetchWithTimeout('https://example.com', { method: 'POST' })
    await expect(response.text()).resolves.toBe('ok')
    expect(fetchSpy).toHaveBeenCalledWith('https://example.com', expect.objectContaining({ method: 'POST', signal: expect.any(globalThis.AbortSignal) }))
    fetchSpy.mockRestore()
  })

  it('fetchWithTimeout B aborts after 10 seconds', async () => {
    vi.useFakeTimers()
    let signal: globalThis.AbortSignal | undefined = undefined
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementationOnce((_input, init) => {
      signal = init?.signal ?? undefined
      return new Promise<Response>(resolve => {
        setTimeout(() => resolve(new Response('late')), 20_000)
      })
    })
    const pending = fetchWithTimeout('https://example.com')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(signal).toHaveProperty('aborted', true)
    await vi.advanceTimersByTimeAsync(10_000)
    await pending
    fetchSpy.mockRestore()
    vi.useRealTimers()
  })
})
