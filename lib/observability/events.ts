export const events = [
  'painting.created', 'painting.updated', 'painting.revision_conflict',
  'painting.deleted', 'painting.save_uncertain', 'painting.delete_uncertain',
  'collection.created', 'collection.updated', 'collection.deleted',
  'gallery.reordered', 'gallery.revision_conflict',
  'image.rejected', 'image.processing_failed', 'image.upload_failed', 'image.replaced',
  'storage.read_failed', 'storage.cleanup_pending', 'storage.cleanup_failed',
  'storage.cleanup_retry', 'storage.cleanup_completed', 'storage.reconciliation_failed',
  'database.request_failed', 'profile.read_failed', 'profile.save_failed',
  'auth.provider_failed', 'auth.recovery_failed', 'application.request_failed',
  'application.client_failed',
] as const;

export type EventName = typeof events[number];

export function isEvent(value: unknown): value is EventName {
  return events.some(event => event === value);
}
