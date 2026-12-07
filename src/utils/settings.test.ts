import { Result } from 'shuutils'
import type { checkConvexUrl } from '../db/convex-client.utils'
import { mockItem, mockState } from './mock.utils'
import { convexUrlFieldError, isConvexUrlValid, isSettingsRequired, normalizeConvexUrl, saveSettings, settingsCopy, shouldRedirectToSettings } from './settings.utils'

const deploymentUrl = 'https://happy-animal-123.convex.cloud'

function mockDeps(overrides: Partial<Parameters<typeof saveSettings>[1]> = {}) {
  const currentState = mockState({ credentials: { convexUrl: deploymentUrl, wrap: 'wrapA' }, items: [mockItem()], itemsTimestamp: 42 })
  const check = vi.fn<typeof checkConvexUrl>(async () => {
    await Promise.resolve()
    return Result.ok(1)
  })
  const persistItems = vi.fn<() => Promise<void>>(async () => {
    await Promise.resolve()
  })
  const persistSettings = vi.fn<() => Promise<void>>(async () => {
    await Promise.resolve()
  })
  const deps = { check, currentState, isOnline: () => true, persistItems, persistSettings, ...overrides }
  return { check, currentState, deps, persistItems, persistSettings }
}

describe('settings.utils', () => {
  it('normalizeConvexUrl A trims and drops trailing slashes', () => {
    expect(normalizeConvexUrl(`  ${deploymentUrl}//  `)).toBe(deploymentUrl)
  })

  it('normalizeConvexUrl B turns the http actions host into the client one', () => {
    expect(normalizeConvexUrl('https://happy-animal-123.convex.site/')).toBe(deploymentUrl)
  })

  it('isConvexUrlValid A accepts a cloud url, even pasted with extra spaces', () => {
    expect(isConvexUrlValid(` ${deploymentUrl}/`)).toBe(true)
  })

  it('isConvexUrlValid B refuses local dev and other urls', () => {
    expect(isConvexUrlValid('http://127.0.0.1:3210')).toBe(false)
    expect(isConvexUrlValid('https://happy-animal-123.convex.cloud/api')).toBe(false)
    expect(isConvexUrlValid('http://happy-animal-123.convex.cloud')).toBe(false)
  })

  it('convexUrlFieldError A nothing to say for an empty or valid url', () => {
    expect(convexUrlFieldError('  ')).toBe('')
    expect(convexUrlFieldError(deploymentUrl)).toBe('')
  })

  it('convexUrlFieldError B explains the expected shape', () => {
    expect(convexUrlFieldError('happy-animal')).toBe(settingsCopy.invalidUrl)
  })

  it('saveSettings A same url keeps the items and saves the normalised values', async () => {
    const { check, currentState, deps, persistItems, persistSettings } = mockDeps()
    const result = await saveSettings({ convexUrl: ` ${deploymentUrl}/ `, wrap: ' wrapB ' }, deps)
    expect(result).toStrictEqual(Result.ok(settingsCopy.success))
    expect(check).toHaveBeenCalledWith(deploymentUrl)
    expect(currentState.credentials).toStrictEqual({ convexUrl: deploymentUrl, wrap: 'wrapB' })
    expect(currentState.items).toHaveLength(1)
    expect(persistItems).not.toHaveBeenCalled()
    expect(persistSettings).toHaveBeenCalledOnce()
  })

  it('saveSettings B another url empties the items first', async () => {
    const { currentState, deps, persistItems } = mockDeps()
    const result = await saveSettings({ convexUrl: 'https://other-animal-456.convex.site', wrap: '' }, deps)
    expect(result.ok).toBe(true)
    expect(currentState.items).toHaveLength(0)
    expect(currentState.itemsTimestamp).toBe(0)
    expect(persistItems).toHaveBeenCalledOnce()
    expect(currentState.credentials.convexUrl).toBe('https://other-animal-456.convex.cloud')
  })

  it('saveSettings C invalid url is refused before any check', async () => {
    const { check, deps } = mockDeps()
    const result = await saveSettings({ convexUrl: 'http://127.0.0.1:3210', wrap: '' }, deps)
    expect(result).toStrictEqual(Result.error(settingsCopy.invalidUrl))
    expect(check).not.toHaveBeenCalled()
  })

  it('saveSettings D invalid WrapAPI key is refused', async () => {
    const { check, deps } = mockDeps()
    const result = await saveSettings({ convexUrl: deploymentUrl, wrap: 'not a key' }, deps)
    expect(result).toStrictEqual(Result.error(settingsCopy.invalidWrap))
    expect(check).not.toHaveBeenCalled()
  })

  it('saveSettings E offline is refused before any check', async () => {
    const { check, deps } = mockDeps({ isOnline: () => false })
    const result = await saveSettings({ convexUrl: deploymentUrl, wrap: '' }, deps)
    expect(result).toStrictEqual(Result.error(settingsCopy.offline))
    expect(check).not.toHaveBeenCalled()
  })

  it('saveSettings F a failed check saves nothing', async () => {
    const { check, currentState, deps, persistSettings } = mockDeps()
    check.mockResolvedValueOnce(Result.error('This deployment runs an older schema, redeploy the convex/ folder from this repo'))
    const result = await saveSettings({ convexUrl: 'https://other-animal-456.convex.cloud', wrap: '' }, deps)
    expect(result).toStrictEqual(Result.error('This deployment runs an older schema, redeploy the convex/ folder from this repo'))
    expect(currentState.credentials.convexUrl).toBe(deploymentUrl)
    expect(currentState.items).toHaveLength(1)
    expect(persistSettings).not.toHaveBeenCalled()
  })

  it('saveSettings G default deps refuse an invalid url', async () => {
    const result = await saveSettings({ convexUrl: 'nope', wrap: '' })
    expect(result).toStrictEqual(Result.error(settingsCopy.invalidUrl))
  })

  it('saveSettings H default deps refuse to check while offline', async () => {
    const onlineSpy = vi.spyOn(globalThis.navigator, 'onLine', 'get').mockReturnValue(false)
    const result = await saveSettings({ convexUrl: deploymentUrl, wrap: '' })
    expect(result).toStrictEqual(Result.error(settingsCopy.offline))
    onlineSpy.mockRestore()
  })

  it('isSettingsRequired A only the first load without url asks for settings', () => {
    expect(isSettingsRequired('settings-required')).toBe(true)
    expect(isSettingsRequired('loading')).toBe(false)
    expect(isSettingsRequired('failed')).toBe(false)
  })

  it('shouldRedirectToSettings A sends every other page to settings', () => {
    expect(shouldRedirectToSettings(true, '/')).toBe(true)
    expect(shouldRedirectToSettings(true, '/items')).toBe(true)
    expect(shouldRedirectToSettings(true, '/item/add')).toBe(true)
  })

  it('shouldRedirectToSettings B keeps settings and kitchen sink, and everything once set up', () => {
    expect(shouldRedirectToSettings(true, '/settings')).toBe(false)
    expect(shouldRedirectToSettings(true, '/kitchen-sink')).toBe(false)
    expect(shouldRedirectToSettings(false, '/items')).toBe(false)
  })
})
