import { Result } from 'shuutils'
import { itemsLoadCopy, itemsLoadView, loadItems } from './items-load.utils'
import { mockItem, mockState } from './mock.utils'

describe('items-load.utils', () => {
  it('loadItems A a successful load makes the app ready', async () => {
    const currentState = mockState({ status: 'failed' })
    const result = await loadItems(currentState, () => Promise.resolve(Result.ok('3 items loaded')))
    expect(result.ok).toBe(true)
    expect(currentState.status).toBe('ready')
  })

  it('loadItems B a failed load with a url keeps the app usable on its cache', async () => {
    const currentState = mockState({ items: [mockItem()], status: 'loading' })
    const result = await loadItems(currentState, () => Promise.resolve(Result.error(itemsLoadCopy.failed)))
    expect(result.ok).toBe(false)
    expect(currentState.status).toBe('failed')
  })

  it('loadItems C a failed load without url requires the settings', async () => {
    const currentState = mockState({ credentials: { convexUrl: '', wrap: '' } })
    await loadItems(currentState, () => Promise.resolve(Result.error('the Convex deployment URL is required, set it in Settings')))
    expect(currentState.status).toBe('settings-required')
  })

  it('loadItems D uses the real loader by default', async () => {
    const result = await loadItems(mockState({ credentials: { convexUrl: '', wrap: '' } }))
    expect(result.ok).toBe(false)
  })

  it('itemsLoadView A loader only while the first load runs on an empty cache', () => {
    expect(itemsLoadView('loading', 0)).toBe('loading')
    expect(itemsLoadView('loading', 3)).toBe('none')
  })

  it('itemsLoadView B a failed load shows the retry, cache or not', () => {
    expect(itemsLoadView('failed', 0)).toBe('failed')
    expect(itemsLoadView('failed', 3)).toBe('failed')
  })

  it('itemsLoadView C nothing to show otherwise', () => {
    expect(itemsLoadView('ready', 0)).toBe('none')
    expect(itemsLoadView('settings-required', 0)).toBe('none')
  })
})
