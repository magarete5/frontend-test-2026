import Header from '#/components/features/header'

import { FeatureFlagEditor } from './components/feature-flag-editor'

function YourCode() {
  return (
    <section>
      <Header
        title="Feature Flag Editor"
        subTitle="Describe a flag in the form. The flag file preview updates as you type."
      />
      <FeatureFlagEditor />
    </section>
  )
}

export default YourCode
