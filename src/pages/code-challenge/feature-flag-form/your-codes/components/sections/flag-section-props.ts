import type { FeatureFlagForm } from '../../form/use-feature-flag-form'

/** What every section of a flag receives. */
export interface FlagSectionProps {
  form: FeatureFlagForm
  /** Which flag of the form this section edits. */
  flagIndex: number
}
