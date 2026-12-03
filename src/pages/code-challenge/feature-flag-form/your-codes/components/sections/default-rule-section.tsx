import { memo } from 'react'

import { servePaths } from '../../form/serve-paths'
import { SectionCard } from '../layout/building-blocks'
import type { FlagSectionProps } from './flag-section-props'
import { ServeEditor } from './serve-editor'

function DefaultRuleSectionComponent({ form, flagIndex }: FlagSectionProps) {
  return (
    <SectionCard
      title="Default rule"
      description="What a user gets when no targeting rule matches."
    >
      <ServeEditor
        form={form}
        flagIndex={flagIndex}
        path={servePaths.defaultRule(flagIndex)}
      />
    </SectionCard>
  )
}

export const DefaultRuleSection = memo(DefaultRuleSectionComponent)
