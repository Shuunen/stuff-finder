import { AppButton } from '../components/app-button'
import { AppPageCard } from '../components/app-page-card'
import { AppSettingsForm } from '../components/app-settings-form'
import { downloadItems } from '../utils/database.utils'
import { navigate } from '../utils/navigation.utils'
import { settingsCopy, shouldShowMigrationBanner } from '../utils/settings.utils'

function reloadPage() {
  globalThis.location.reload()
}

function openKitchenSink() {
  navigate('/kitchen-sink')
}

export function PageSettings() {
  return (
    <AppPageCard cardTitle="Settings" pageCode="settings" pageTitle="Settings">
      <div className="flex flex-col gap-4">
        {shouldShowMigrationBanner() && (
          <p className="rounded-md bg-pastel-1 px-4 py-2 text-center font-semibold text-black" data-testid="settings-banner-migration" role="status">
            {settingsCopy.migration}
          </p>
        )}
        <p>Stuff-Finder needs the URL of your Convex deployment to access your data, it is only stored in your browser.</p>
        <div className="flex gap-2 font-mono text-sm opacity-50">
          <span>App version</span>
          <span data-testid="settings-version" id="unique-mark" />
        </div>
        <AppSettingsForm />
      </div>
      <div className="flex flex-wrap gap-2">
        <AppButton name="download" label="Download items" onClick={downloadItems} />
        <AppButton name="reload" label="Reload page" onClick={reloadPage} />
        <AppButton name="kitchen-sink" label="Kitchen sink" onClick={openKitchenSink} />
      </div>
    </AppPageCard>
  )
}
