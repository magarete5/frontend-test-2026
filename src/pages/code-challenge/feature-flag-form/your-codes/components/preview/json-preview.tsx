import {
  Suspense,
  lazy,
  memo,
  useDeferredValue,
  useMemo,
  useState,
} from 'react'
import { useStore } from '@tanstack/react-form'
import { ClientOnly } from '@tanstack/react-router'
import { Check, CircleAlert, CircleCheck, Copy, Download } from 'lucide-react'

import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { collectIssues } from '../../form/form-issues'
import { toFeatureFlag } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { getFlagFileJsonSchema, stringifyFlagFile } from '../../model/output'
import type { FeatureFlagFormValues } from '../../model/types'

const MonacoViewer = lazy(() => import('./monaco-viewer'))

const DOCUMENTS = {
  output: { label: 'flags.json', path: 'flags.json' },
  schema: { label: 'JSON Schema', path: 'flags.schema.json' },
} as const

type DocumentId = keyof typeof DOCUMENTS
const DOCUMENT_IDS = Object.keys(DOCUMENTS) as DocumentId[]

function getDocument(id: DocumentId, values: FeatureFlagFormValues): string {
  return id === 'schema'
    ? getFlagFileJsonSchema()
    : stringifyFlagFile(toFeatureFlag(values))
}

/**
 * Live view of what the form produces: the flag file itself and the JSON
 * Schema that file follows.
 */
function JsonPreviewComponent({ form }: { form: FeatureFlagForm }) {
  const [documentId, setDocumentId] = useState<DocumentId>('output')
  const [copied, setCopied] = useState(false)

  // Read on demand, so the toolbar never re-renders while the user types.
  const currentDocument = () => getDocument(documentId, form.state.values)

  async function copy() {
    await navigator.clipboard.writeText(currentDocument())
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }

  function download() {
    const blob = new Blob([currentDocument()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = DOCUMENTS[documentId].path
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section
      aria-label="Live preview"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xs"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <div
          role="group"
          aria-label="Document"
          className="inline-flex rounded-lg border border-input p-0.5"
        >
          {DOCUMENT_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === documentId}
              onClick={() => setDocumentId(id)}
              className={cn(
                'h-6 rounded-md px-2 font-mono text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                id === documentId
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {DOCUMENTS[id].label}
            </button>
          ))}
        </div>

        <ValidityBadge form={form} />

        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={copied ? 'Copied' : 'Copy to clipboard'}
            title={copied ? 'Copied' : 'Copy to clipboard'}
            onClick={() => void copy()}
          >
            {copied ? (
              <Check aria-hidden="true" />
            ) : (
              <Copy aria-hidden="true" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Download file"
            title="Download file"
            onClick={download}
          >
            <Download aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="min-h-0 flex-1">
        {/* form.Subscribe scopes the re-render to the editor: it is the only
            part of the preview that depends on the form values. */}
        <form.Subscribe selector={(state) => state.values}>
          {(values) => <LiveDocument documentId={documentId} values={values} />}
        </form.Subscribe>
      </div>
    </section>
  )
}

export const JsonPreview = memo(JsonPreviewComponent)

interface LiveDocumentProps {
  documentId: DocumentId
  values: FeatureFlagFormValues
}

function LiveDocument({ documentId, values }: LiveDocumentProps) {
  const text = useMemo(
    () => getDocument(documentId, values),
    [documentId, values],
  )
  // Typing stays responsive: React may render the form first and let the
  // editor catch up a frame later.
  const deferredText = useDeferredValue(text)

  // The same text as plain markup: what the server renders, and what is
  // visible until Monaco has loaded.
  const plain = <PlainDocument text={deferredText} />

  return (
    <ClientOnly fallback={plain}>
      <Suspense fallback={plain}>
        <MonacoViewer
          value={deferredText}
          path={DOCUMENTS[documentId].path}
          loading={plain}
        />
      </Suspense>
    </ClientOnly>
  )
}

function PlainDocument({ text }: { text: string }) {
  return (
    <pre className="h-full w-full overflow-auto p-4 text-left font-mono text-xs leading-relaxed">
      {text}
    </pre>
  )
}

/** Counts the form's current problems, shown or not. */
function ValidityBadge({ form }: { form: FeatureFlagForm }) {
  const issueCount = useStore(
    form.store,
    (state) => collectIssues(state.errorMap.onChange).length,
  )

  return issueCount === 0 ? (
    <Badge variant="success">
      <CircleCheck aria-hidden="true" />
      Valid
    </Badge>
  ) : (
    <Badge variant="destructive">
      <CircleAlert aria-hidden="true" />
      {issueCount} {issueCount === 1 ? 'problem' : 'problems'}
    </Badge>
  )
}
