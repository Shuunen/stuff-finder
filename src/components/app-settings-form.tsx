import TextField from '@mui/material/TextField'
import { type ChangeEvent, type SubmitEvent, useCallback, useState } from 'react'
import { logger } from '../utils/logger.utils'
import { convexUrlFieldError, isConvexUrlValid, saveSettings, settingsCopy } from '../utils/settings.utils'
import { state } from '../utils/state.utils'
import { AppButton } from './app-button'

function goHomeAndReload() {
  globalThis.location.assign('/')
}

function useSettingsForm() {
  const [convexUrl, setConvexUrl] = useState(state.credentials.convexUrl)
  const [wrap, setWrap] = useState(state.credentials.wrap)
  const [isChecking, setIsChecking] = useState(false)
  const [error, setError] = useState('')
  const onConvexUrlChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setConvexUrl(event.target.value)
    setError('')
  }, [])
  const onWrapChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setWrap(event.target.value)
    setError('')
  }, [])
  const save = useCallback(async () => {
    setIsChecking(true)
    const result = await saveSettings({ convexUrl, wrap })
    if (result.ok) {
      logger.showSuccess(result.value)
      goHomeAndReload()
      return
    }
    // only the copy shown to the user is logged, never the url
    logger.warn('saveSettings failed', result.error)
    setError(result.error)
    setIsChecking(false)
  }, [convexUrl, wrap])
  const onSubmit = useCallback(
    (event: SubmitEvent<HTMLFormElement>) => {
      event.preventDefault()
      void save()
    },
    [save],
  )
  return { canSave: isConvexUrlValid(convexUrl) && !isChecking, convexUrl, error, fieldError: convexUrlFieldError(convexUrl), isChecking, onConvexUrlChange, onSubmit, onWrapChange, wrap }
}

export function AppSettingsForm() {
  const { canSave, convexUrl, error, fieldError, isChecking, onConvexUrlChange, onSubmit, onWrapChange, wrap } = useSettingsForm()
  return (
    <form autoComplete="off" className="flex flex-col gap-6 md:min-w-176" data-testid="settings-form" noValidate onSubmit={onSubmit} spellCheck={false}>
      <TextField
        error={fieldError !== ''}
        label="Convex deployment URL"
        onChange={onConvexUrlChange}
        placeholder="https://happy-animal-123.convex.cloud"
        required
        slotProps={{ htmlInput: { 'data-testid': 'settings-convex-url' } }}
        value={convexUrl}
        variant="standard"
      />
      {fieldError !== '' && (
        <p className="-mt-4 text-sm text-primary" data-testid="settings-convex-url-error">
          {fieldError}
        </p>
      )}
      <TextField label="WrapAPI key (optional, enables barcode suggestions)" onChange={onWrapChange} slotProps={{ htmlInput: { 'data-testid': 'settings-wrap' } }} value={wrap} variant="standard" />
      <div className="flex flex-col items-center gap-2">
        {error !== '' && (
          <p className="text-center text-primary" data-testid="settings-error" role="alert">
            {error}
          </p>
        )}
        <AppButton disabled={!canSave} label={isChecking ? settingsCopy.checking : 'Save'} name="save" testId="settings-save" type="submit" variant="outlined" />
      </div>
    </form>
  )
}
