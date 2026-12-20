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
      'id,title,medium,description,width,height,depth,price_cents,availability,visibility,photo_path,photo_ids,featured',
    )
    .eq('visibility', 'published')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });

  if (error) {
    throw new Error(
      'The gallery is temporarily unavailable. Please try again.',
    );
  }

  return data ?? [];
}