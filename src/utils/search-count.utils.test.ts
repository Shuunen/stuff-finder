import { searchCountState, watchSearchCountState } from './search-count.utils'

describe('search-count.utils', () => {
  it('starts without any result count', () => {
    expect(searchCountState.resultCount).toBeUndefined()
  })

  it('notifies the watchers when the result count changes', () => {
    const received: (number | undefined)[] = []
    watchSearchCountState('resultCount', () => {
      received.push(searchCountState.resultCount)
    })
    searchCountState.resultCount = 12
    searchCountState.resultCount = undefined
    expect(received).toStrictEqual([12, undefined])
  })
})
