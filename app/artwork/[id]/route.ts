import { z } from 'zod';
import { requestDb } from '@/lib/db';
import { getPaintingPhoto } from '@/lib/storage';

export const runtime = 'nodejs';

const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!z.uuid().safeParse(id).success) {
    return new Response(null, { status: 404, headers });
  }

  try {
    const db = await requestDb();

    const { data, error } = await db
      .from('paintings')
      .select('photo_path')
      .eq('id', id)
      .single();

    if (error || !data?.photo_path) {
      return new Response(null, { status: 404, headers });
    }

    const photo = await getPaintingPhoto(data.photo_path);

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