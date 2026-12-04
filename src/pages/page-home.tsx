import { AppHomeRecent } from '../components/app-home-recent'
import { AppQuickSearch } from '../components/app-quick-search'
import { AppTape } from '../components/app-tape'
import { setPageTitle } from '../utils/browser.utils'
import { logger } from '../utils/logger.utils'

export function PageHome({ ...properties }: Readonly<Record<string, unknown>>) {
  logger.debug('PageHome', { properties })
  setPageTitle('Home')

  return (
    <div className="relative flex w-full grow animate-fade-up flex-col pb-12" data-testid="home">
      <div className="flex h-[calc(100dvh-11rem)] shrink-0 items-center justify-center">
        <div className="flex flex-col" data-testid="home-content">
          <div className="relative inline-block">
            <span className="font-display text-[clamp(44px,12vw,62px)] leading-none font-extrabold">Stuff Finder</span>
            <span data-testid="home-dot" className="ml-1 inline-block size-3 animate-bounce-in-left rounded-full border-2 bg-primary align-baseline" />
            <AppTape className="absolute -top-8 left-24 -rotate-4" />
            <p className="my-4 text-grey">Where the heck did I put my label maker?</p>
          </div>
          <AppQuickSearch />
        </div>
      </div>
      {/* the page scrolls as a whole, the section is pulled up so it starts just under the search which stays centered */}
      <div className="relative z-10 mx-auto -mt-[calc(50dvh-13.7rem)] w-full max-w-5xl px-4 pt-4" data-testid="home-below">
        <AppHomeRecent />
      </div>
    </div>
  )
}
