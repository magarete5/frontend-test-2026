import {
  Suspense,
  lazy,
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useStore } from '@tanstack/react-form'
import { ClientOnly } from '@tanstack/react-router'
import { Check, CircleAlert, CircleCheck, Copy, Download } from 'lucide-react'

import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { useCan } from '../../form/access'
import { FOCUS_RING } from '../../form/fields/field-shell'
import { countIssues } from '../../form/form-issues'
import { toEditorState } from '../../form/query-paths'
import type { FeatureFlagForm } from '../../form/use-feature-flag-form'
import { getFlagFileJsonSchema, stringifyFlagFile } from '../../model/output'
import type { EditorFormValues } from '../../model/types'

const MonacoViewer = lazy(() => import('./monaco-viewer'))

/** The flag formats are keyed by the model's name for them. */
const DOCUMENTS = {
  assignment: {
    label: 'flags.json',
    path: 'flags.json',
    hint: 'The answer to the assignment: the flag file in the format of expected.json.',
  },
  goff: {
    label: 'GO Feature Flag',
    path: 'flags.goff.json',
    hint: 'Extra: the same flags as GO Feature Flag loads them, with no "flags" wrapper and double quotes in queries.',
  },
  schema: {
    label: 'JSON Schema',
    path: 'flags.schema.json',
    hint: 'Extra: the JSON Schema that flags.json follows.',
  },
} as const

type DocumentId = keyof typeof DOCUMENTS
const DOCUMENT_IDS = Object.keys(DOCUMENTS) as DocumentId[]

function getDocument(id: DocumentId, values: EditorFormValues): string {
  return id === 'schema'
    ? getFlagFileJsonSchema()
    : stringifyFlagFile(toEditorState(values), id)
}

/**
 * Live view of what the form produces: the flag file in the assignment's
 * format, the same flags as GO Feature Flag loads them, and the JSON Schema
 * the flag file follows.
 */
function JsonPreviewComponent({ form }: { form: FeatureFlagForm }) {
  const [documentId, setDocumentId] = useState<DocumentId>('assignment')

  return (
    <section
      aria-label="Live preview"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xs"
    >
      {/* Two fixed rows, so nothing jumps when the badge changes width. */}
      <header className="space-y-2 border-b border-border px-3 py-2 [&_button:enabled]:cursor-pointer">
        {/* A filled track with a raised segment: the open document stays
            easy to spot in both themes, and the three fit the narrow column. */}
        <div
          role="group"
          aria-label="Document"
          className="flex w-full rounded-lg bg-muted p-0.5"
        >
          {DOCUMENT_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === documentId}
              onClick={() => setDocumentId(id)}
              className={cn(
                'h-6 flex-auto rounded-md px-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                FOCUS_RING,
                id === documentId
                  ? 'bg-background text-foreground shadow-xs dark:bg-input'
                  : 'text-foreground/70 hover:text-foreground',
              )}
            >
              {DOCUMENTS[id].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ValidityBadge form={form} />
          <ExportButtons form={form} documentId={documentId} />
        </div>

        <DocumentNote form={form} documentId={documentId} />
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

/**
 * Says what the open tab is. For the GO Feature Flag format it also says
 * what that format cannot express, so a rule that serves "on to 50%" is not
 * silently turned into "on to everyone".
 */
function DocumentNote({
  form,
  documentId,
}: {
  form: FeatureFlagForm
  documentId: DocumentId
}) {
  const droppedPercentages = useStore(form.store, (state) =>
    documentId === 'goff'
      ? state.values.flags
          .flatMap((flag) => flag.targeting)
          .filter(
            (rule) =>
              rule.serve.mode === 'variation' && rule.percentage !== 100,
          ).length
      : 0,
  )

  return (
    <p className="text-xs text-muted-foreground">
      {DOCUMENTS[documentId].hint}
      {droppedPercentages > 0 ? (
        <span className="text-amber-700 dark:text-amber-300">
          {' '}
          {droppedPercentages === 1
            ? '1 rule serves its variation'
            : `${droppedPercentages} rules serve their variation`}{' '}
          to a percentage of matching users. GO Feature Flag has no such
          setting, so it is left out: use a percentage rollout instead.
        </span>
      ) : null}
    </p>
  )
}

interface LiveDocumentProps {
  documentId: DocumentId
  values: EditorFormValues
}

function LiveDocument({ documentId, values }: LiveDocumentProps) {
  const text = useMemo(
    () => getDocument(documentId, values),
    [documentId, values],
  )
  // Typing stays responsive: React may render the form first and let the
  // editor catch up a frame later.
  const deferredText = useDeferredValue(text)

  // Memoized on the text: while the deferred value lags behind, this render
  // returns the very same elements and React skips the editor entirely.
  return useMemo(() => {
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
  }, [deferredText, documentId])
}

function PlainDocument({ text }: { text: string }) {
  return (
    <pre className="h-full w-full overflow-auto p-4 text-left font-mono text-xs leading-relaxed">
      {text}
    </pre>
  )
}

function useIssueCount(form: FeatureFlagForm): number {
  return useStore(form.store, (state) => countIssues(state.errorMap.onChange))
}

/** What the last export did, shown for a moment next to the buttons. */
type ExportFeedback = 'idle' | 'copied' | 'failed' | 'downloaded'

const FEEDBACK_MS = 2500

interface ExportButtonsProps {
  form: FeatureFlagForm
  documentId: DocumentId
}

/**
 * Copy and download. A flag file with problems is not offered for export:
 * duplicate or empty names would silently drop entries from it.
 */
function ExportButtons({ form, documentId }: ExportButtonsProps) {
  const [feedback, setFeedback] = useState<ExportFeedback>('idle')
  const resetTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(resetTimer.current), [])

  const mayExport = useCan('export')
  const hasProblems = useIssueCount(form) > 0 && documentId !== 'schema'
  const isBlocked = !mayExport || hasProblems
  const fileName = DOCUMENTS[documentId].path
  const copyLabel = 'Copy to clipboard'
  const messages: Record<ExportFeedback, string> = {
    idle: '',
    copied: 'Copied',
    downloaded: `Downloaded ${fileName}`,
    failed: 'Could not copy. Select the text and copy it by hand.',
  }

  // Read on demand, so nothing here re-renders while the user types.
  const currentDocument = () => getDocument(documentId, form.state.values)

  function show(next: ExportFeedback) {
    window.clearTimeout(resetTimer.current)
    setFeedback(next)
    // A failure stays until the next attempt: it says what to do instead.
    if (next === 'failed') return
    resetTimer.current = window.setTimeout(
      () => setFeedback('idle'),
      FEEDBACK_MS,
    )
  }

  async function copy() {
    try {
      // `navigator.clipboard` only exists on https and localhost.
      await navigator.clipboard.writeText(currentDocument())
      show('copied')
    } catch {
      show('failed')
    }
  }

  function download() {
    const blob = new Blob([currentDocument()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    // After the click has been handled: some browsers cancel a download
    // whose URL is revoked right away.
    setTimeout(() => URL.revokeObjectURL(url), 0)
    show('downloaded')
  }

  return (
    <>
      {/* One status line: read out when an export succeeds, and printed on a
          line of its own when copying failed, since that needs an action. */}
      <span
        role="status"
        className={
          feedback === 'failed'
            ? 'order-last basis-full text-xs text-destructive'
            : 'sr-only'
        }
      >
        {messages[feedback]}
      </span>
      {/* Disabled buttons ignore the pointer, so the wrapper carries the
          reason they are disabled. */}
      <div
        title={
          !mayExport
            ? 'Your role may not export the flag file'
            : hasProblems
              ? 'Fix the problems before exporting the flag file'
              : undefined
        }
        className={cn(
          'ml-auto flex items-center gap-1',
          isBlocked && 'cursor-not-allowed',
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={isBlocked}
          aria-label={copyLabel}
          title={isBlocked ? undefined : copyLabel}
          onClick={() => void copy()}
        >
          {feedback === 'copied' ? (
            <Check
              aria-hidden="true"
              className="text-emerald-600 dark:text-emerald-400"
            />
          ) : feedback === 'failed' ? (
            <CircleAlert aria-hidden="true" className="text-destructive" />
          ) : (
            <Copy aria-hidden="true" />
          )}
        </Button>
        {/* The one filled button of the editor: what the form produces is
            this file. */}
        <Button
          type="button"
          size="sm"
          disabled={isBlocked}
          title={isBlocked ? undefined : `Download ${fileName}`}
          onClick={download}
          className="hover:bg-primary/90"
        >
          {feedback === 'downloaded' ? (
            <Check aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          Download
        </Button>
      </div>
    </>
  )
}

/**
 * Counts the form's current problems, including those on fields the user has
 * not visited and on flags that are not open. Pressing it runs the same check
 * as the Validate button, which lists every problem with a link to it, so a
 * problem that is counted can always be found.
 */
function ValidityBadge({ form }: { form: FeatureFlagForm }) {
  const issueCount = useIssueCount(form)

  if (issueCount === 0) {
    return (
      <Badge variant="success">
        <CircleCheck aria-hidden="true" />
        Valid
      </Badge>
    )
  }

  return (
    <button
      type="button"
      title="Show the problems"
      onClick={() => void form.handleSubmit()}
      className={cn('rounded-full', FOCUS_RING)}
    >
      {/* Outlined instead of tinted: red text on the red tint is too faint
          in the light theme. */}
      <Badge
        variant="destructive"
        className="cursor-pointer border-destructive/50 bg-transparent hover:underline"
      >
        <CircleAlert aria-hidden="true" />
        {issueCount} {issueCount === 1 ? 'problem' : 'problems'}
      </Badge>
    </button>
  )
}
