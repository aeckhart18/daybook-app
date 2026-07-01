/** Lightweight unique id — no crypto/uuid dependency needed for local-only v1 data. */
export function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
