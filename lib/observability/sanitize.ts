export type Metadata = {
  correlationId?: string;
  durationMs?: number;
  visibility?: 'draft' | 'published' | 'hidden';
};

export function sanitize({ correlationId, durationMs, visibility }: Metadata): Metadata {
  const safe: Metadata = {};
  if (typeof correlationId === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(correlationId)) {
    safe.correlationId = correlationId;
  }
  if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs >= 0) {
    safe.durationMs = Math.round(durationMs);
  }
  if (visibility === 'draft' || visibility === 'published' || visibility === 'hidden') {
    safe.visibility = visibility;
  }
  return safe;
}
