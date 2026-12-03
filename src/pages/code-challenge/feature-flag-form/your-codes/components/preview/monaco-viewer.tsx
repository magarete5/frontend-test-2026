import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import Editor from '@monaco-editor/react'
import type { EditorProps } from '@monaco-editor/react'

const OPTIONS: EditorProps['options'] = {
  readOnly: true,
  domReadOnly: true,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  renderLineHighlight: 'none',
  lineNumbersMinChars: 3,
  fontSize: 13,
  tabSize: 2,
  wordWrap: 'on',
  contextmenu: false,
  stickyScroll: { enabled: false },
  padding: { top: 12, bottom: 12 },
}

interface MonacoViewerProps {
  value: string
  /** Model path. A distinct path per document keeps their scroll positions apart. */
  path: string
  /** Shown while Monaco itself is loading. */
  loading: ReactNode
}

/**
 * Read-only Monaco editor. It lives in its own module so the editor is only
 * downloaded in the browser, through `React.lazy` (see `json-preview.tsx`).
 */
export default function MonacoViewer({
  value,
  path,
  loading,
}: MonacoViewerProps) {
  const isDark = useIsDarkTheme()

  return (
    <Editor
      height="100%"
      language="json"
      path={path}
      value={value}
      theme={isDark ? 'vs-dark' : 'light'}
      loading={loading}
      options={{ ...OPTIONS, ariaLabel: `${path} preview, read-only` }}
    />
  )
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
  return () => observer.disconnect()
}

/** Follows the app theme, which the layout toggles via a class on <html>. */
function useIsDarkTheme(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  )
}
