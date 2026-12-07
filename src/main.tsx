import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import './assets/styles.css'
import { loadFromDexie, openDatabase } from './db/db-init'
import { migrateFromLocalStorage } from './db/db-migrate'
import { loadItems } from './utils/items-load.utils'
import { logger } from './utils/logger.utils'

logger.info('app start')

const root = document.querySelector('#app')
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
else logger.error('root not found')

await openDatabase()
await migrateFromLocalStorage()
await loadFromDexie()
await loadItems()
