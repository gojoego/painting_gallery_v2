import 'server-only';
import { log } from '../observability/logger';
import { connection } from 'next/server';
import { z } from 'zod';
import { publicDb } from '../db';
import { homepageSelection } from './featured';
import type { Collection, Painting } from '../paintings/painting';

export type GalleryCard = Pick<Painting,
  'id' | 'title' | 'medium' | 'width' | 'height' | 'depth' | 'price_cents' | 'availability' | 'visibility'
> & { featured: boolean; collection: Pick<Collection, 'id' | 'name'> | null };

type Detail = GalleryCard & Pick<Painting, 'description'> & { photo_ids: string[] };
type GalleryEntry = GalleryCard & { collection: Collection | null };

const cardFields = 'id,title,medium,width,height,depth,price_cents,availability,visibility,featured';
const collection = 'collection:collections(id,name)';
// Without generated database types the SDK infers an array for this nullable foreign key.
const series = z.object({ id: z.uuid(), name: z.string() });
const fullSeries = series.extend({ description: z.string().nullable() });

function published<Fields extends string>(fields: Fields, order?: 'gallery' | 'featured') {
  const query = publicDb().from('paintings').select(fields).eq('visibility', 'published');
  if (!order) return query;
  if (order === 'featured') query.order('featured', { ascending: false });
  return query.order('gallery_rank', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });
}

function galleryUnavailable(): never {
  log('error', 'database.request_failed');
  throw new Error('The gallery is temporarily unavailable. Please try again.');
}

export async function publishedPaintings(): Promise<GalleryEntry[]> {
  await connection();
  const { data, error } = await published(
    `${cardFields},collection:collections(id,name,description)`, 'gallery',
  );
  if (error) galleryUnavailable();
  return (data ?? []).map(row => ({ ...row, collection: fullSeries.nullable().parse(row.collection) }));
}

export async function homepagePaintings(): Promise<GalleryCard[]> {
  await connection();
  // Rank featured works first, then drop any non-featured padding if a pick exists.
  const query = published(`${cardFields},${collection}`, 'featured');
  const { data, error } = await query.limit(3);
  if (error) galleryUnavailable();
  return homepageSelection((data ?? []).map(row => ({ ...row, collection: series.nullable().parse(row.collection) })));
}

export async function publishedPaintingById(id: string): Promise<Detail | undefined> {
  if (!z.uuid().safeParse(id).success) return undefined;
  await connection();
  const { data, error } = await published(`${cardFields},description,photo_ids,${collection}`)
    .eq('id', id).limit(1);
  if (error) galleryUnavailable();
  const row = data?.[0];
  return row && { ...row, collection: series.nullable().parse(row.collection) };
}
