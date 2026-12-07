import { expect, type Page, type Route, test } from '@playwright/test'
import { invariant } from 'es-toolkit'

async function stubPrint(page: Page) {
  await page.addInitScript(() => {
    globalThis.print = () => undefined
  })
}

async function clickSpeedDialAction(page: Page, name: string) {
  await page.getByTestId(`speed-dial-action-${name}`).evaluate(element => {
    if (element instanceof HTMLElement) element.click()
  })
}

type Item = {
  createdAt: string
  id: string
  barcode: string
  box: string
  brand: string
  details: string
  drawer: number
  isPrinted: boolean
  name: string
  photos: { ref: string; url: string }[]
  price: number
  reference: string
  status: string
}

const SAMPLE_ITEMS: Item[] = [
  {
    barcode: '1234567890',
    box: 'A (apple)',
    brand: 'Apple',
    createdAt: '2025-01-01T00:00:00.000Z',
    details: 'MacBook Pro with M3 chip',
    drawer: 2,
    id: 'item-001',
    isPrinted: false,
    name: 'MacBook Pro',
    photos: [],
    price: 1500,
    reference: 'MBP-M3-2023',
    status: 'bought',
  },
  {
    barcode: '',
    box: 'H (hardware)',
    brand: 'Sony',
    createdAt: '2025-01-02T00:00:00.000Z',
    details: 'Noise cancelling headphones',
    drawer: 2,
    id: 'item-002',
    isPrinted: true,
    name: 'WH-1000XM4',
    photos: [],
    price: 300,
    reference: 'WH1000XM4',
    status: 'bought',
  },
  {
    barcode: '',
    box: 'Bureau',
    brand: '',
    createdAt: '2025-01-03T00:00:00.000Z',
    details: '',
    drawer: 2,
    id: 'item-003',
    isPrinted: false,
    name: 'label maker',
    photos: [],
    price: 0,
    reference: 'LABEL-001',
    status: 'bought',
  },
]

async function seedDatabase(page: Page, dbItems: Item[] = SAMPLE_ITEMS) {
  await page.evaluate(
    itemsToSeed =>
      new Promise<void>((resolve, reject) => {
        // Dexie version 2 is IndexedDB version 20, seeding at that version means no upgrade runs on load
        const request = indexedDB.open('stuff-finder', 20)
        request.addEventListener('upgradeneeded', event => {
          const db = (event.target as IDBOpenDBRequest).result
          if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: '$id' })
          if (!db.objectStoreNames.contains('itemsById')) db.createObjectStore('itemsById', { keyPath: 'id' })
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
        })
        request.addEventListener('success', event => {
          const db = (event.target as IDBOpenDBRequest).result
          const tx = db.transaction(['itemsById', 'meta'], 'readwrite')
          tx.objectStore('itemsById').clear()
          tx.objectStore('meta').clear()
          for (const item of itemsToSeed) tx.objectStore('itemsById').put(item)
          tx.objectStore('meta').put({ key: 'credentials', value: { convexUrl: 'https://happy-animal-123.convex.cloud', wrap: '' } })
          tx.objectStore('meta').put({ key: 'itemsTimestamp', value: Date.now() })
          tx.addEventListener('complete', () => {
            db.close()
            resolve()
          })
          tx.addEventListener('error', () => {
            db.close()
            reject(new Error('IDB transaction failed'))
          })
        })
        request.addEventListener('error', () => reject(new Error('IDB open failed')))
      }),
    dbItems,
  )
}

test.beforeEach(async ({ page }) => {
  await page.route('https://*.convex.cloud/**', route => route.abort())
  // waitUntil:'commit' establishes the app origin without letting React initialize and read stale IDB data
  await page.goto('/', { waitUntil: 'commit' })
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase('stuff-finder')
        request.addEventListener('success', () => resolve())
        request.addEventListener('error', () => reject(new Error('IDB delete failed')))
      }),
  )
})

test('page loads without uncaught errors', async ({ page }) => {
  const pageErrors: Error[] = []
  page.on('pageerror', err => pageErrors.push(err))
  await seedDatabase(page)
  await page.goto('/')
  expect(pageErrors).toHaveLength(0)
})

test('page title is correct', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await expect(page).toHaveTitle(/Stuff Finder/u)
})

test('root element mounts and renders content', async ({ page }) => {
  await expect(page.locator('#app')).toBeAttached()
  await expect(page.locator('#app')).not.toBeEmpty()
})

test('without a deployment url every page sends to settings', async ({ page }) => {
  await page.goto('/items')
  await expect(page).toHaveURL(/\/settings$/u)
  await page.goto('/metrics')
  await expect(page).toHaveURL(/\/settings$/u)
  await page.goto('/item/add')
  await expect(page).toHaveURL(/\/settings$/u)
  await page.goto('/')
  await expect(page).toHaveURL(/\/settings$/u)
})

test('without a deployment url only settings is offered', async ({ page }) => {
  await page.goto('/settings')
  await expect(page.getByTestId('page-settings')).toBeVisible()
  await expect(page.getByTestId('app-floating-dock-input')).toHaveCount(0)
  await expect(page.getByTestId('app-header').getByTestId('app-button-settings')).toBeVisible()
  await expect(page.getByTestId('app-header').getByTestId('app-button-see-all')).toHaveCount(0)
  await expect(page.getByTestId('app-header').getByTestId('app-button-item-count')).toHaveCount(0)
  await expect(page.getByTestId('app-header').getByTestId('app-button-add-item')).toHaveCount(0)
  await expect(page.getByTestId('speed-dial-action-settings')).toHaveCount(1)
  await expect(page.getByTestId('speed-dial-action-add')).toHaveCount(0)
  await expect(page.getByTestId('speed-dial-action-metrics')).toHaveCount(0)
  await expect(page.getByTestId('speed-dial-action-scan')).toHaveCount(0)
  await expect(page.getByTestId('speed-dial-action-home')).toHaveCount(0)
})

test('settings page renders credential form', async ({ page }) => {
  await page.goto('/settings')
  await expect(page.getByTestId('page-settings')).toBeVisible()
  await expect(page.getByTestId('app-card-page-card')).toBeVisible()
})

test('home page shows correct item count', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await expect(page.getByTestId('home')).toBeVisible()
  await expect(page.getByTestId('app-button-item-count')).toContainText('3 things')
})

test('home page shows quick-search input when ready', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await expect(page.getByTestId('home').getByTestId('app-floating-dock-input')).toBeVisible()
})

test('settings button navigates to settings page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await page.getByTestId('app-button-settings').click()
  await expect(page).toHaveURL(/\/settings/u)
  await expect(page.getByTestId('page-settings')).toBeVisible()
})

test('add button navigates to the add item page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await page.getByTestId('app-button-add-item').click()
  await expect(page).toHaveURL(/\/item\/add/u)
})

test('header logo is hidden on home and brings back home from other pages', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await expect(page.getByTestId('app-header-logo')).toHaveCount(0)
  await page.getByTestId('app-button-settings').click()
  await page.getByTestId('app-header-logo').click()
  await expect(page.getByTestId('home')).toBeVisible()
})

test('quick-search with a single match navigates directly to item details', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  const searchInput = page.getByTestId('home').getByTestId('app-floating-dock-input')
  await searchInput.fill('label')
  await searchInput.press('Enter')
  await expect(page).toHaveURL(/\/item\/details\/LABEL-001\/label-maker/u)
  await expect(page.getByTestId('page-item-details')).toBeVisible()
})

test('search page shows results for a matching term', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/search/macbook')
  await expect(page.getByTestId('page-search')).toBeVisible()
  await expect(page.getByTestId('app-button-item-count')).toContainText('results found')
})

test('search page shows empty state when no items match', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/search/zzznomatch999')
  await expect(page.getByTestId('page-search')).toBeVisible()
  await expect(page.getByTestId('page-search')).toContainText('Nothing found')
})

test('empty search result shows add button that navigates to item add page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/search/zzznomatch999')
  await page.getByTestId('app-button-next').click()
  await expect(page).toHaveURL(/\/item\/add/u)
  await expect(page.getByTestId('page-item-add')).toBeVisible()
})

test('item add page renders form', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/add')
  await expect(page.getByTestId('page-item-add')).toBeVisible()
})

test('item details page shows item metadata and action buttons', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await expect(page.getByTestId('page-item-details')).toBeVisible()
  await expect(page.getByTestId('item-detail-meta')).toBeVisible()
  await expect(page.getByTestId('item-detail-actions')).toBeVisible()
})

test('edit button on item details navigates to edit form', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-edit').click()
  await expect(page).toHaveURL(/\/item\/edit\/MBP-M3-2023/u)
  await expect(page.getByTestId('page-item-edit')).toBeVisible()
})

test('item edit form is pre-filled with existing item data', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/edit/MBP-M3-2023')
  await expect(page.getByTestId('page-item-edit')).toBeVisible()
  await expect(page.getByTestId('app-form-field-name').locator('input')).toHaveValue('MacBook Pro')
})

test('item details url gets the readable name segment', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await expect(page).toHaveURL(/\/item\/details\/MBP-M3-2023\/macbook-pro$/u)
})

test('item details finds the item whatever the reference case and name segment', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/mbp-m3-2023/old-name')
  await expect(page.getByTestId('app-pill-reference')).toContainText('MBP-M3-2023')
  await expect(page).toHaveURL(/\/item\/details\/MBP-M3-2023\/macbook-pro$/u)
})

test('navigating to a nonexistent item id shows not-found message', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/nonexistent-id')
  await expect(page.getByTestId('item-not-found')).toBeVisible()
})

test('metrics page renders', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await expect(page.getByTestId('page-metrics')).toBeVisible()
})

test('clicking a storage location on the metrics page shows the box content', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('metric-entry-link').first().click()
  await expect(page.getByTestId('page-box')).toBeVisible()
  await expect(page.getByTestId('box-title')).toBeVisible()
  await expect(page.getByTestId('app-item-list')).toBeVisible()
})

test('box drawer page lets the user go back to the whole box', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('metric-entry-link').first().click()
  await expect(page.getByTestId('page-box')).toBeVisible()
  await page.getByTestId('app-button-loc-sticker').first().click()
  await page.getByTestId('app-button-show-other-drawers').click()
  await expect(page.getByTestId('page-box')).toBeVisible()
  await expect(page.getByTestId('app-button-show-other-drawers')).toBeHidden()
})

test('kitchen-sink page renders', async ({ page }) => {
  await page.goto('/kitchen-sink')
  await expect(page.getByTestId('page-kitchen-sink')).toBeVisible()
})

test('navigating to an unknown route shows the error page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/this-page-does-not-exist')
  await expect(page.getByTestId('page-error')).toBeVisible()
})

test('scan page renders', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/scan')
  await expect(page.getByTestId('page-scan')).toBeVisible()
})

test('print page renders for an existing item', async ({ page }) => {
  await stubPrint(page)
  await seedDatabase(page)
  await page.goto('/item/print/MBP-M3-2023')
  await expect(page.getByTestId('page-item-print')).toBeVisible()
  await expect(page.getByTestId('page-item-print')).toContainText('MacBook Pro')
})

test('print page size toggle buttons are visible', async ({ page }) => {
  await stubPrint(page)
  await seedDatabase(page)
  await page.goto('/item/print/MBP-M3-2023')
  await expect(page.getByTestId('print-size-group')).toBeVisible()
})

test('print page highlight switch is visible', async ({ page }) => {
  await stubPrint(page)
  await seedDatabase(page)
  await page.goto('/item/print/MBP-M3-2023')
  await expect(page.getByTestId('highlight-switch')).toBeVisible()
})

test('print label button on item details navigates to print page', async ({ page }) => {
  await stubPrint(page)
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-print-label').click()
  await expect(page).toHaveURL(/\/item\/print\/MBP-M3-2023/u)
  await expect(page.getByTestId('page-item-print')).toBeVisible()
})

test('item details shows price pill for items with a price', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await expect(page.getByTestId('app-pill-price')).toContainText('1500')
})

test('item details shows barcode pill for items with a barcode', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await expect(page.getByTestId('app-pill-barcode')).toContainText('1234567890')
})

test('item details shows reference pill for items with a reference', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await expect(page.getByTestId('app-pill-reference')).toContainText('MBP-M3-2023')
})

test('item details shows print status pill', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await expect(page.getByTestId('app-pill-print-status')).toContainText('not printed')
})

test('item details shows printed status for already-printed items', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/WH1000XM4')
  await expect(page.getByTestId('app-pill-print-status')).toContainText('printed')
})

test('more button opens action menu with edit, clone, and delete options', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-more').click()
  await expect(page.getByTestId('menu-item-edit')).toBeVisible()
  await expect(page.getByTestId('menu-item-clone')).toBeVisible()
  await expect(page.getByTestId('menu-item-delete')).toBeVisible()
})

test('more menu edit option navigates to item edit page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-more').click()
  await page.getByTestId('menu-item-edit').click()
  await expect(page).toHaveURL(/\/item\/edit\/MBP-M3-2023/u)
  await expect(page.getByTestId('page-item-edit')).toBeVisible()
})

test('more menu delete option shows confirmation dialog', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-more').click()
  await page.getByTestId('menu-item-delete').click()
  await expect(page.getByTestId('delete-dialog')).toBeVisible()
  await expect(page.getByTestId('delete-dialog')).toContainText('Delete item')
})

test('confirm button in delete dialog deletes the item and navigates away', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  // Convex wire format of a successful mutation
  await page.route('https://*.convex.cloud/api/mutation', route => route.fulfill({ body: '{"logLines":[],"status":"success","value":null}', contentType: 'application/json', status: 200 }))
  await page.getByTestId('app-button-more').click()
  await page.getByTestId('menu-item-delete').click()
  await page.getByTestId('app-button-delete').click()
  await expect(page.getByTestId('page-item-details')).not.toBeVisible()
})

test('cancel button in delete dialog closes the dialog', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-more').click()
  await page.getByTestId('menu-item-delete').click()
  await expect(page.getByTestId('delete-dialog')).toBeVisible()
  await page.getByTestId('app-button-cancel').click()
  await expect(page.getByTestId('delete-dialog')).not.toBeVisible()
  await expect(page.getByTestId('page-item-details')).toBeVisible()
})

test('quick-search with multiple matches navigates to the search page', async ({ page }) => {
  await seedDatabase(page, [
    { ...SAMPLE_ITEMS[0], id: 'item-001', name: 'Blue Widget' },
    { ...SAMPLE_ITEMS[1], id: 'item-002', name: 'Blue Gadget' },
    { ...SAMPLE_ITEMS[2], id: 'item-003', name: 'Red Thing' },
  ])
  await page.goto('/')
  const searchInput = page.getByTestId('home').getByTestId('app-floating-dock-input')
  await searchInput.fill('Blue')
  await searchInput.press('Enter')
  await expect(page).toHaveURL(/\/search\/Blue/u)
  await expect(page.getByTestId('page-search')).toBeVisible()
})

test('clicking a search result navigates to item details', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/search/Apple')
  await expect(page.getByTestId('page-search')).toBeVisible()
  await page.getByTestId('app-item-list').locator('a').first().click()
  await expect(page.getByTestId('page-item-details')).toBeVisible()
})

test('speed dial is visible on non-home pages', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await expect(page.getByTestId('app-speed-dial')).toBeVisible()
})

test('speed dial opens when clicking the actions button', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('speed-dial-fab').click()
  await expect(page.getByTestId('app-speed-dial-backdrop')).toBeVisible()
})

test('speed dial navigates to settings when settings action is clicked', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('speed-dial-fab').click()
  // MUI SpeedDial keeps action buttons at CSS scale(0) in the DOM even when open;
  // dispatch the click directly to bypass Playwright's geometry checks
  await clickSpeedDialAction(page, 'settings')
  await expect(page).toHaveURL(/\/settings/u)
  await expect(page.getByTestId('page-settings')).toBeVisible()
})

test('speed dial navigates to add item when add action is clicked', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('speed-dial-fab').click()
  // MUI SpeedDial keeps action buttons at CSS scale(0) in the DOM even when open;
  // dispatch the click directly to bypass Playwright's geometry checks
  await clickSpeedDialAction(page, 'add')
  await expect(page).toHaveURL(/\/item\/add/u)
  await expect(page.getByTestId('page-item-add')).toBeVisible()
})

test('item add page shows the search term when navigated from a failed search', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/item/add/widget')
  await expect(page.getByTestId('page-item-add')).toBeVisible()
  await expect(page.getByTestId('page-item-add')).toContainText('widget')
})

test('more menu clone option navigates to item add page and pre-fills the form', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  await seedDatabase(page)
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-more').click()
  await page.getByTestId('menu-item-clone').click()
  await expect(page).toHaveURL(/\/item\/add/u)
  await expect(page.getByTestId('page-item-add')).toBeVisible()
  await page.getByTestId('app-form').locator('input').first().click()
  await expect(page.getByTestId('app-form-field-name').locator('input')).toHaveValue('MacBook Pro')
})

test('speed dial navigates home when home action is clicked', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('speed-dial-fab').click()
  await clickSpeedDialAction(page, 'home')
  await expect(page.getByTestId('home')).toBeVisible()
})

test('speed dial navigates to metrics when metrics action is clicked', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/settings')
  await page.getByTestId('speed-dial-fab').click()
  await clickSpeedDialAction(page, 'metrics')
  await expect(page).toHaveURL(/\/metrics/u)
  await expect(page.getByTestId('page-metrics')).toBeVisible()
})

test('speed dial navigates to scan when scan action is clicked', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('speed-dial-fab').click()
  await clickSpeedDialAction(page, 'scan')
  await expect(page).toHaveURL(/\/scan/u)
  await expect(page.getByTestId('page-scan')).toBeVisible()
})

test('speed dial has no reload action', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/metrics')
  await page.getByTestId('speed-dial-fab').click()
  await expect(page.getByTestId('speed-dial-action-reload')).toHaveCount(0)
})

test('speed dial has no home action on the home page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await page.getByTestId('speed-dial-fab').click()
  await expect(page.getByTestId('speed-dial-action-settings')).toBeAttached()
  await expect(page.getByTestId('speed-dial-action-home')).toHaveCount(0)
})

test('settings page reload button reloads the page', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await page.getByTestId('app-button-settings').click()
  await expect(page.getByTestId('page-settings')).toBeVisible()
  await page.evaluate(() => {
    ;(globalThis as unknown as { reloadMark: boolean }).reloadMark = true
  })
  await page.getByTestId('app-button-reload').click()
  await page.waitForFunction(() => !(globalThis as unknown as { reloadMark?: boolean }).reloadMark)
})

test('settings page kitchen sink button opens the kitchen sink', async ({ page }) => {
  await seedDatabase(page)
  await page.goto('/')
  await page.getByTestId('app-button-settings').click()
  await page.getByTestId('app-button-kitchen-sink').click()
  await expect(page).toHaveURL(/\/kitchen-sink/u)
  await expect(page.getByTestId('page-kitchen-sink')).toBeVisible()
})

test('highlight switch toggles checked state when clicked', async ({ page }) => {
  await stubPrint(page)
  await seedDatabase(page)
  await page.goto('/item/print/MBP-M3-2023')
  // the page auto-prints on load then updates the item, wait for that update toast, not the earlier items load one
  await expect(page.locator('.shu-toast', { hasText: 'item as printed' })).toBeAttached()
  const switchInput = page.getByTestId('highlight-switch').locator('input[type="checkbox"]')
  await expect(switchInput).not.toBeChecked()
  await switchInput.click({ force: true })
  await expect(switchInput).toBeChecked()
})

async function seedAppwriteDatabase(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        // Dexie version 1 is IndexedDB version 10, the app then runs its Convex upgrade on load
        const request = indexedDB.open('stuff-finder', 10)
        request.addEventListener('upgradeneeded', event => {
          const db = (event.target as IDBOpenDBRequest).result
          db.createObjectStore('items', { keyPath: '$id' })
          db.createObjectStore('meta', { keyPath: 'key' })
        })
        request.addEventListener('success', event => {
          const db = (event.target as IDBOpenDBRequest).result
          const tx = db.transaction(['items', 'meta'], 'readwrite')
          tx.objectStore('items').put({ $id: 'appwrite-1', name: 'old item', reference: 'OLD-1' })
          tx.objectStore('meta').put({ key: 'credentials', value: { bucketId: 'b', collectionId: 'c', databaseId: 'd', wrap: 'wrapKey' } })
          tx.objectStore('meta').put({ key: 'itemsTimestamp', value: Date.now() })
          tx.addEventListener('complete', () => {
            db.close()
            resolve()
          })
          tx.addEventListener('error', () => {
            db.close()
            reject(new Error('IDB transaction failed'))
          })
        })
        request.addEventListener('error', () => reject(new Error('IDB open failed')))
      }),
  )
}

async function stubConvexQueries(page: Page, schemaVersion: number) {
  await page.route('https://*.convex.cloud/api/query', async route => {
    const { path } = route.request().postDataJSON() as { path: string }
    const value = path === 'items:health' ? { schemaVersion } : []
    await route.fulfill({ body: JSON.stringify({ logLines: [], status: 'success', value }), contentType: 'application/json', status: 200 })
  })
}

test('settings upgrade from Appwrite asks for the deployment url', async ({ page }) => {
  await seedAppwriteDatabase(page)
  await page.goto('/settings')
  await expect(page.getByTestId('settings-convex-url')).toHaveValue('')
  await expect(page.getByTestId('settings-save')).toBeDisabled()
})

test('settings invalid url explains the expected shape and keeps save disabled', async ({ page }) => {
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill('http://127.0.0.1:3210')
  await expect(page.getByTestId('settings-convex-url-error')).toHaveText('Use your deployment URL, like https://happy-animal-123.convex.cloud')
  await expect(page.getByTestId('settings-save')).toBeDisabled()
})

test('settings unreachable deployment shows an error and saves nothing', async ({ page }) => {
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill('https://happy-animal-123.convex.cloud')
  await page.getByTestId('settings-save').click()
  await expect(page.getByTestId('settings-error')).toHaveText("This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder")
  await expect(page.getByTestId('settings-save')).toBeEnabled()
  await expect(page).toHaveURL(/\/settings$/u)
})

test('settings older schema asks to redeploy', async ({ page }) => {
  await stubConvexQueries(page, 0)
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill('https://happy-animal-123.convex.cloud')
  await page.getByTestId('settings-save').click()
  await expect(page.getByTestId('settings-error')).toHaveText('This deployment runs an older schema, redeploy the convex/ folder from this repo')
})

test('settings saves a normalised url and goes home', async ({ page }) => {
  await stubConvexQueries(page, 1)
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill(' https://happy-animal-123.convex.site/ ')
  await page.getByTestId('settings-save').click()
  await expect(page.getByTestId('home')).toBeVisible()
  await page.goto('/settings')
  await expect(page.getByTestId('settings-convex-url')).toHaveValue('https://happy-animal-123.convex.cloud')
})

test('items failed load shows a retry that loads the items', async ({ page }) => {
  await seedDatabase(page, [])
  await page.goto('/')
  await expect(page.getByTestId('items-failed')).toContainText('Could not load items, check your connection or Settings')
  await stubConvexQueries(page, 1)
  await page.getByTestId('items-retry').click()
  await expect(page.getByTestId('items-failed')).toHaveCount(0)
})

test('items failed load links to the settings', async ({ page }) => {
  await seedDatabase(page, [])
  await page.goto('/')
  await page.getByTestId('items-settings').click()
  await expect(page.getByTestId('page-settings')).toBeVisible()
})

test('items first load on an empty cache shows the loader', async ({ page }) => {
  const pending: Route[] = []
  await page.route('https://*.convex.cloud/api/query', route => {
    pending.push(route)
  })
  await seedDatabase(page, [])
  await page.goto('/')
  await expect(page.getByTestId('app-loader-label')).toHaveText('Loading your items...')
  await Promise.all(pending.map(route => route.fulfill({ body: JSON.stringify({ logLines: [], status: 'success', value: [] }), contentType: 'application/json', status: 200 })))
  await expect(page.getByTestId('app-loader-label')).toHaveCount(0)
})

// a 1x1 transparent png
const pngBytes = globalThis.Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

type ConvexStub = Readonly<{ error?: Record<string, string>; value?: unknown }>

type ConvexCall = { args: Record<string, unknown>; path: string }

/**
 * Answers the Convex queries and mutations in its wire format, an unstubbed function fails like an unreachable deployment
 * @param page the page
 * @param stubs the answer of each function, like `items:create`
 * @returns the calls received, in order
 */
async function stubConvexApi(page: Page, stubs: Record<string, ConvexStub>) {
  const calls: ConvexCall[] = []
  await page.route(/\.convex\.cloud\/api\/(?:query|mutation)$/u, route => {
    const { args, path } = route.request().postDataJSON() as { args: Record<string, unknown>[]; path: string }
    calls.push({ args: args[0] ?? {}, path })
    const stub = stubs[path]
    if (stub === undefined) return route.abort()
    if (stub.error !== undefined) return route.fulfill({ body: JSON.stringify({ errorData: stub.error, errorMessage: 'stubbed error', logLines: [], status: 'error' }), contentType: 'application/json', status: 200 })
    // a function returning nothing answers a null value, which JSON.stringify cannot write from undefined
    const body = stub.value === undefined ? '{"logLines":[],"status":"success","value":null}' : JSON.stringify({ logLines: [], status: 'success', value: stub.value })
    return route.fulfill({ body, contentType: 'application/json', status: 200 })
  })
  return calls
}

function itemDoc(item: Item) {
  const { id, ...fields } = item
  return { ...fields, _creationTime: 1, _id: id, updatedAt: item.createdAt }
}

// the form applies a change 100 ms after the last keystroke, a quicker next field would drop this one
const formUpdateDelayMs = 200

async function fillItemField(page: Page, field: string, value: string) {
  await page.getByTestId(`app-form-field-${field}`).locator('input').fill(value)
  await page.waitForTimeout(formUpdateDelayMs)
}

test('item edit saves through the Convex update mutation', async ({ page }) => {
  await seedDatabase(page)
  const [macbook] = SAMPLE_ITEMS
  invariant(macbook, 'the sample items hold a macbook')
  const calls = await stubConvexApi(page, { 'items:getByReference': { value: itemDoc({ ...macbook, name: 'MacBook Pro M3' }) }, 'items:update': {} })
  await page.goto('/item/details/MBP-M3-2023')
  await page.getByTestId('app-button-edit').click()
  await fillItemField(page, 'name', 'MacBook Pro M3')
  await page.getByTestId('app-button-submit').click()
  // a saved edit goes back to the details, which show the item returned by the backend
  await expect(page.getByTestId('app-item-details')).toContainText('MacBook Pro M3')
  const update = calls.find(call => call.path === 'items:update')
  expect(update?.args).toMatchObject({ id: 'item-001', name: 'MacBook Pro M3', reference: 'MBP-M3-2023' })
})

test('item add uploads the photo then creates the item', async ({ page }) => {
  await seedDatabase(page)
  const labelMaker = SAMPLE_ITEMS.at(-1)
  invariant(labelMaker, 'the sample items hold a label maker')
  const created = { ...labelMaker, id: 'item-new', name: 'Soldering iron', photos: [{ ref: 'kg2new', url: 'https://happy-animal-123.convex.cloud/api/storage/kg2new' }], reference: 'SOLDER-01' }
  const calls = await stubConvexApi(page, {
    'items:create': { value: 'item-new' },
    'items:getByReference': { value: itemDoc(created) },
    'photos:generateUploadUrl': { value: 'https://happy-animal-123.convex.cloud/api/storage/upload?token=abc' },
  })
  await page.route('https://shop.example/iron.png', route => route.fulfill({ body: pngBytes, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, status: 200 }))
  await page.route('https://happy-animal-123.convex.cloud/api/storage/upload?token=abc', route => route.fulfill({ body: '{"storageId":"kg2new"}', contentType: 'application/json', status: 200 }))
  await page.route('https://happy-animal-123.convex.cloud/api/storage/kg2new', route => route.fulfill({ body: pngBytes, contentType: 'image/png', status: 200 }))
  await page.goto('/item/add')
  await fillItemField(page, 'name', 'Soldering iron')
  await fillItemField(page, 'reference', 'SOLDER-01')
  await fillItemField(page, 'photo', 'https://shop.example/iron.png')
  await page.getByTestId('app-button-submit').click()
  await expect(page).toHaveURL(/\/item\/print\/SOLDER-01/u)
  const create = calls.find(call => call.path === 'items:create')
  expect(create?.args).toMatchObject({ name: 'Soldering iron', photos: ['kg2new'], reference: 'SOLDER-01' })
})

test('item add refused by the backend keeps the form and explains why', async ({ page }) => {
  await seedDatabase(page)
  await stubConvexApi(page, { 'items:create': { error: { code: 'REFERENCE_EXISTS', value: 'solder-01' } } })
  await page.goto('/item/add')
  await fillItemField(page, 'name', 'Soldering iron')
  await fillItemField(page, 'reference', 'SOLDER-01')
  await page.getByTestId('app-button-submit').click()
  await expect(page.locator('.shu-toast').filter({ hasText: 'Another item already uses this reference' })).toBeVisible()
  await expect(page).toHaveURL(/\/item\/add/u)
  await expect(page.getByTestId('app-form-field-name').locator('input')).toHaveValue('Soldering iron')
})

test('item details shows a photo served by Convex storage', async ({ page }) => {
  const [macbook] = SAMPLE_ITEMS
  invariant(macbook, 'the sample items hold a macbook')
  await seedDatabase(page, [{ ...macbook, photos: [{ ref: 'kg2abc', url: 'https://happy-animal-123.convex.cloud/api/storage/kg2abc' }] }])
  await page.route('https://happy-animal-123.convex.cloud/api/storage/kg2abc', route => route.fulfill({ body: pngBytes, contentType: 'image/png', status: 200 }))
  await page.goto('/item/details/MBP-M3-2023')
  const image = page.getByTestId('item-detail-image')
  await expect(image).toHaveAttribute('src', 'https://happy-animal-123.convex.cloud/api/storage/kg2abc')
  await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
})

test('settings deployment answering 500 is reported as unreachable', async ({ page }) => {
  await page.route('https://*.convex.cloud/api/query', route => route.fulfill({ body: 'Internal Server Error', status: 500 }))
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill('https://happy-animal-123.convex.cloud')
  await page.getByTestId('settings-save').click()
  await expect(page.getByTestId('settings-error')).toHaveText("This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder")
})

test('settings deployment throwing a ConvexError is reported as unreachable', async ({ page }) => {
  await stubConvexApi(page, { 'items:health': { error: { code: 'UNEXPECTED' } } })
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill('https://happy-animal-123.convex.cloud')
  await page.getByTestId('settings-save').click()
  await expect(page.getByTestId('settings-error')).toHaveText("This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder")
})

test('settings deployment that never answers times out after 10 seconds', async ({ page }) => {
  await page.clock.install()
  // the request is left pending, like a deployment that never answers
  await page.route('https://*.convex.cloud/api/query', () => undefined)
  await page.goto('/settings')
  await page.getByTestId('settings-convex-url').fill('https://happy-animal-123.convex.cloud')
  // the timeout starts right before the request, so the clock moves only once the request is sent
  const requested = page.waitForRequest(/\.convex\.cloud\/api\/query$/u)
  await page.getByTestId('settings-save').click()
  await requested
  await expect(page.getByTestId('settings-save')).toContainText('Checking...')
  await page.clock.fastForward(10_000)
  await expect(page.getByTestId('settings-error')).toHaveText("This doesn't look like a Stuff Finder Convex deployment, check the URL and that you deployed the convex/ folder")
  await expect(page.getByTestId('settings-save')).toContainText('Save')
})
