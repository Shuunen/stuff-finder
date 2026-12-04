import { createState } from 'shuutils'

/** the number of results of the search currently displayed, undefined while loading or when not on the search page */
export const { state: searchCountState, watchState: watchSearchCountState } = createState({
  resultCount: undefined as number | undefined,
})
