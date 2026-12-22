import type { EditablePainting } from '@/lib/paintings/painting';

export const editorFields =
  'id,title,medium,description,width,height,depth,price_cents,availability,visibility,featured,collection_id,revision,photo_ids';

// Keep the initial render and the confirmed update on the same client-safe contract.
export function editorPainting(row: EditablePainting): EditablePainting {
  return {
    id: row.id,
    title: row.title,
    medium: row.medium,
    description: row.description,
    width: row.width,
    height: row.height,
    depth: row.depth,
    price_cents: row.price_cents,
    availability: row.availability,
    visibility: row.visibility,
    featured: row.featured,
    collection_id: row.collection_id,
    revision: row.revision,
    photo_ids: row.photo_ids,
  };
}
