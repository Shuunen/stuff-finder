import { useCallback } from 'react'
import { safeParse } from 'valibot'
import { AppButton } from '../components/app-button'
import { AppForm } from '../components/app-form'
import { AppPageCard } from '../components/app-page-card'
import { checkConvexUrl } from '../db/convex-client.utils'
import { syncItemsToDb, syncSettingsToDb } from '../db/db-init'
import { downloadItems } from '../utils/database.utils'
import { logger } from '../utils/logger.utils'
import { navigate } from '../utils/navigation.utils'
import { settingsForm } from '../utils/settings.utils'
import { state } from '../utils/state.utils'
import { settingsSchema, type SettingsFormData } from './page-settings.schemas'

function reloadPage() {
  globalThis.location.reload()
}

function openKitchenSink() {
  navigate('/kitchen-sink')
}

export function PageSettings() {
  const onSubmit = useCallback(async (form: typeof settingsForm) => {
    const formData: SettingsFormData = {
      convexUrl: form.fields.convexUrl.value.trim(),
      wrap: form.fields.wrap.value.trim(),
    }
    const parsed = safeParse(settingsSchema, formData)
    if (!parsed.success) {
      logger.error('settings validation failed', parsed.issues)
      return
    }
    const check = await checkConvexUrl(parsed.output.convexUrl)
    if (!check.ok) {
      logger.showError(check.error)
      return
    }
    // another deployment holds other data, never show the previous one
    if (parsed.output.convexUrl !== state.credentials.convexUrl) {
      state.items = []
      state.itemsTimestamp = 0
      await syncItemsToDb()
    }
    state.credentials = { convexUrl: parsed.output.convexUrl, wrap: parsed.output.wrap }
    // the debounced sync would be lost by the reload, so persist right now
    await syncSettingsToDb()
    logger.showSuccess('Connected to Convex')
    document.location.reload()
  }, [])

  return (
    <AppPageCard cardTitle="Settings" pageCode="settings" pageTitle="Settings">
      <div className="flex flex-col">
        <p className="mb-2">Stuff-Finder needs the URL of your Convex deployment to access your data, it is only stored in your browser.</p>
        <div className="mb-2 flex gap-2 font-mono text-sm opacity-50">
          <span>App version</span>
          <span data-testid="settings-version" id="unique-mark" />
        </div>
        <AppForm initialForm={settingsForm} onSubmit={onSubmit} />
      </div>
      <div className="flex flex-wrap gap-2">
        <AppButton name="download" label="Download items" onClick={downloadItems} />
        <AppButton name="reload" label="Reload page" onClick={reloadPage} />
        <AppButton name="kitchen-sink" label="Kitchen sink" onClick={openKitchenSink} />
      </div>
    </AppPageCard>
  )
}
