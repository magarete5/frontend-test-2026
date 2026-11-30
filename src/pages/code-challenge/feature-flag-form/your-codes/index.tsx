import Header from '#/components/features/header'

import { FeatureFlagEditor } from './components/feature-flag-editor'

function YourCode() {
  return (
    <section>
      <Header
        title="Feature Flag Editor"
        subTitle="Describe a flag on the left. The flag file on the right updates as you type."
      />
      <FeatureFlagEditor />
    </section>
  )
}

export default YourCode
