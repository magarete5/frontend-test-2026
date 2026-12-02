/**
 * Focus indicator of the controls this editor draws itself (toggles, tabs,
 * drag handles, focus targets). The ring uses the text color, so it keeps at
 * least 3:1 against every surface of both themes; the template's half
 * transparent ring does not.
 */
export const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-foreground/70'
