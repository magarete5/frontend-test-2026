// jsdom does not implement ResizeObserver, which Radix UI and dnd-kit use to
// measure elements. Layout is irrelevant in these tests, so a no-op is enough.
class ResizeObserverStub implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverStub
