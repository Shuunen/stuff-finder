import { mockState } from './mock.utils'
import { appStatusAfterLoad, state } from './state.utils'

describe('state', () => {
  it('A default', () => {
    expect(state).toMatchInlineSnapshot(`
      {
        "credentials": {
          "convexUrl": "",
          "wrap": "",
        },
        "display": "card",
        "hasUpgradedToConvex": false,
        "items": [],
        "itemsTimestamp": 0,
        "sound": "",
        "status": "loading",
        "theme": "light",
      }
    `)
  })

  it('appStatusAfterLoad A loaded items make the app ready', () => {
    expect(appStatusAfterLoad(true, mockState())).toBe('ready')
  })

  it('appStatusAfterLoad B no deployment url requires the settings', () => {
    expect(appStatusAfterLoad(false, mockState({ credentials: { convexUrl: '', wrap: '' } }))).toBe('settings-required')
  })

  it('appStatusAfterLoad C a failed load keeps the cached items', () => {
    expect(appStatusAfterLoad(false, mockState())).toBe('failed')
  })

  it('appStatusAfterLoad D uses the global state by default', () => {
    expect(appStatusAfterLoad(false)).toBe('settings-required')
  })
})
