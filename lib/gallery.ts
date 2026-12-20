import 'server-only';
import { connection } from 'next/server';
import { publicDb } from './db';
import type { Painting } from './painting';

export async function publishedPaintings(): Promise<Painting[]> {
  await connection();

  const db = publicDb();

  const { data, error } = await db
    .from('paintings')
    .select(
      'id,title,medium,description,width,height,depth,price_cents,availability,visibility,photo_path,photo_ids,featured,collection_id',
    )
    .eq('visibility', 'published')
    .order('gallery_rank', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });

  if (error) {
    throw new Error(
      'The gallery is temporarily unavailable. Please try again.',
    );
  }

  const collections = await db.from('collections').select('id,name,description');
  if (collections.error) throw new Error('Unable to load collections.');
  const byId = new Map(collections.data?.map(item => [item.id, item]));
  return (data ?? []).map(p => ({ ...p, collection: byId.get(p.collection_id) }));
}