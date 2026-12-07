import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { toastError, toastInfo } from 'shuutils'
import { App } from './app'
import './assets/styles.css'
import { loadFromDexie, openDatabase } from './db/db-init'
import { migrateFromLocalStorage } from './db/db-migrate'
import { getItems } from './utils/item.utils'
import { logger } from './utils/logger.utils'
import { appStatusAfterLoad, state } from './utils/state.utils'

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
const result = await getItems()
state.status = appStatusAfterLoad(result.ok)
if (result.ok) toastInfo(result.value)
else toastError(result.error)
