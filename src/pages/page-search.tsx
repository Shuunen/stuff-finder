import { useEffect, useMemo, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { ellipsis } from 'shuutils'
import { AppButtonNext } from '../components/app-button-next'
import { AppItemList } from '../components/app-item-list'
import { AppListHeading } from '../components/app-list-heading'
import { setPageTitle } from '../utils/browser.utils'
import { logger } from '../utils/logger.utils'
import { searchCountState } from '../utils/search-count.utils'
import { state as appState } from '../utils/state.utils'
import { sadAscii } from '../utils/strings.utils'
import { maxNameLength, search, type SearchState } from './page-search.const'

const emptyResults: SearchState['results'] = []

// the results kept in the navigation history can be outdated (item edited or deleted since), so use the latest version of each item
function refreshResults(results: SearchState['results']) {
  if (appState.items.length === 0) return results
  return results.flatMap(result => appState.items.find(item => item.$id === result.$id) ?? [])
}

// oxlint-disable-next-line max-lines-per-function
export function PageSearch() {
  const { input = '' } = useParams<{ input: string }>()
  const { state } = useLocation() as { state: SearchState | null }
  const stateResults = useMemo(() => state?.results ?? emptyResults, [state])
  const [lastSearchedInput, setLastSearchedInput] = useState(() => (stateResults.length > 0 ? input : ''))
  const [asyncResults, setAsyncResults] = useState<SearchState['results']>(() => (stateResults.length > 0 ? stateResults : []))
  const rawResults = stateResults.length > 0 ? stateResults : asyncResults
  const results = useMemo(() => refreshResults(rawResults), [rawResults])
  const loading = stateResults.length === 0 && lastSearchedInput !== input
  useEffect(() => {
    searchCountState.resultCount = loading ? undefined : results.length
    return () => {
      searchCountState.resultCount = undefined
    }
  }, [loading, results.length])
  setPageTitle(`Search for "${ellipsis(input, maxNameLength)}"`)

  useEffect(() => {
    if (stateResults.length > 0) return
    async function runSearch() {
      try {
        const data = await search(input)
        logger.info('search results loaded', { header: data.header, input, results: data.results, state })
        setAsyncResults(data.results)
      } catch (error: unknown) {
        logger.error('search failed', error)
      }
      setLastSearchedInput(input)
    }
    void runSearch()
  }, [input, stateResults, state])

  return (
    <div className="flex h-full grow animate-fade-up flex-col" data-page="search" data-testid="page-search">
      <AppListHeading
        aside={
          !loading && (
            <p className="font-bold md:hidden" data-testid="search-count">
              {results.length} results found
            </p>
          )
        }
        hasToggle={!loading && results.length > 0}
        name="search"
      >
        Looking for &ldquo;{ellipsis(input, maxNameLength)}&rdquo;
      </AppListHeading>

      {loading && (
        <div className="flex flex-1 items-center justify-center" data-testid="search-loading">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-t-transparent" />
        </div>
      )}

      {!loading && results.length > 0 && <AppItemList items={results} />}

      {!loading && results.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-24" data-testid="search-empty">
          <code className="animate-bounce text-4xl text-primary">{sadAscii()}</code>
          <p className="text-center text-grey">Nothing found for &ldquo;{input}&rdquo;</p>
          <AppButtonNext label="Add this thing" url={`/item/add/${input}`} />
        </div>
      )}
    </div>
  )
}
