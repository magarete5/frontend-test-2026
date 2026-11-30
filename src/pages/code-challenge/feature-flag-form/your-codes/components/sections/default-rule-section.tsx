import { memo } from 'react'

import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { useVariationOptions } from '../../form/use-variation-options'
import { SectionCard } from '../layout/section-card'

function DefaultRuleSectionComponent({ form }: { form: FeatureFlagForm }) {
  const variationOptions = useVariationOptions(form)

  return (
    <SectionCard
      title="Default rule"
      description="What a user gets when no targeting rule matches."
    >
      <form.AppField name="defaultRule.variationId">
        {(field) => (
          <field.SelectField
            label="Serve"
            options={variationOptions}
            placeholder="Select a variation"
            className="@md:max-w-xs"
          />
        )}
      </form.AppField>
    </SectionCard>
  )
}

export const DefaultRuleSection = memo(DefaultRuleSectionComponent)
