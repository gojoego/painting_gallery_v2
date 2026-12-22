import { z } from 'zod';
import { pathsOf } from '@/lib/paintings/photos';
import { requestDb } from '@/lib/db';
import { getPaintingPhoto } from '@/lib/storage';

export const runtime = 'nodejs';

const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const image = new URL(request.url).searchParams.get('photo');
  if (!z.uuid().safeParse(id).success || (image !== null && !z.uuid().safeParse(image).success)) {
    return new Response(null, { status: 404, headers });
  }

  try {
    const db = await requestDb();

    const { data, error } = await db
      .from('paintings')
      .select('photo_path,secondary_paths,photo_ids')
      .eq('id', id)
      .maybeSingle();

    if (error) return new Response(null, { status: 503, headers });
    if (!data?.photo_path) {
      return new Response(null, { status: 404, headers });
    }

    const path = image ? pathsOf(data)[data.photo_ids.indexOf(image)] : data.photo_path;
    if (!path) return new Response(null, { status: 404, headers });
    const photo = await getPaintingPhoto(path);

    if (!photo.Body) {
      return new Response(null, { status: 404, headers });
    }

    const bytes = await photo.Body.transformToByteArray();

    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        'Content-Type': 'image/webp',
      },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}