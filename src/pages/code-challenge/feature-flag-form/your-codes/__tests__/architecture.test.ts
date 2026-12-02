import { describe, expect, it } from 'vitest'

/**
 * The layering described in NOTES.md, checked instead of trusted:
 * `components -> form -> model`, never the other way round.
 */

const sources = import.meta.glob<string>('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

type Layer = 'model' | 'form' | 'components'

interface SourceFile {
  /** Path inside the solution folder, e.g. `form/fields/text-fields.tsx`. */
  path: string
  layer: Layer
  imports: string[]
}

const IMPORT_PATTERN = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g

/** Resolves `../model/x` against the importing file, inside the solution. */
function resolve(fromPath: string, specifier: string): string {
  const base = `file:///solution/${fromPath}`
  return new URL(specifier, base).pathname.replace('/solution/', '')
}

const files: SourceFile[] = Object.entries(sources)
  .map(([key, text]) => ({ path: key.replace(/^\.\.\//, ''), text }))
  .filter(({ path }) => !path.includes('__tests__/'))
  .flatMap(({ path, text }) => {
    const layer = path.split('/')[0]
    if (layer !== 'model' && layer !== 'form' && layer !== 'components') {
      return []
    }
    const imports = [...text.matchAll(IMPORT_PATTERN)].map((match) => match[1])
    return [{ path, layer, imports }]
  })

function violations(
  layer: Layer,
  isForbidden: (specifier: string, file: SourceFile) => boolean,
): string[] {
  return files
    .filter((file) => file.layer === layer)
    .flatMap((file) =>
      file.imports
        .filter((specifier) => isForbidden(specifier, file))
        .map((specifier) => `${file.path} imports ${specifier}`),
    )
}

function targetLayer(specifier: string, file: SourceFile): string | undefined {
  return specifier.startsWith('.')
    ? resolve(file.path, specifier).split('/')[0]
    : undefined
}

describe('layering', () => {
  it('finds the source files of all three layers', () => {
    const layers = new Set(files.map((file) => file.layer))
    expect([...layers].sort()).toEqual(['components', 'form', 'model'])
    expect(files.length).toBeGreaterThan(30)
  })

  it('keeps the model free of React, TanStack and the other layers', () => {
    expect(
      violations('model', (specifier, file) => {
        if (!specifier.startsWith('.')) return specifier !== 'zod'
        return targetLayer(specifier, file) !== 'model'
      }),
    ).toEqual([])
  })

  it('keeps the form layer independent of the screens', () => {
    expect(
      violations(
        'form',
        (specifier, file) => targetLayer(specifier, file) === 'components',
      ),
    ).toEqual([])
  })

  it('lets the form layer use shared UI primitives only', () => {
    // `#/` is the app alias. Field components may use the primitives in
    // `src/components/ui` and the `cn` helper, nothing else of the app.
    expect(
      violations(
        'form',
        (specifier) =>
          specifier.startsWith('#/') &&
          !specifier.startsWith('#/components/ui/') &&
          specifier !== '#/lib/utils',
      ),
    ).toEqual([])
  })
})
