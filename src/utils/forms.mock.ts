import { createTextField, type Form } from './forms.utils'

/**
 * A small two fields form, used to test the generic form utils
 */
export const mockSettingsForm = {
  errorMessage: 'Convex deployment URL is required', // this is the default error message when the form is empty
  fields: {
    convexUrl: createTextField({
      isRequired: true,
      label: 'Convex deployment URL',
      link: 'https://docs.convex.dev/production/hosting/',
      regex: /^https:\/\/[a-z0-9-]+\.convex\.cloud$/u,
      value: '',
    }),
    wrap: createTextField({
      // optional, so an empty key is valid from the start
      isValid: true,
      label: 'WrapAPI key (optional, enables barcode suggestions)',
      regex: /^\w*$/u,
      value: '',
    }),
  },
  isTouched: false,
  isValid: false,
} satisfies Form
