import { editorFields, editorPainting } from '../../editor-painting';
import { Inactivity } from '../../inactivity';
import { adminMetadata } from '@/lib/metadata/page-metadata';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireArtist } from '@/lib/db';
import { PaintingForm } from './painting-form';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return adminMetadata('Edit painting');
}
export default async function Edit({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const db = await requireArtist();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [{ data, error }, collections] = await Promise.all([
    db.from('paintings').select(editorFields).eq('id', id).maybeSingle(),
    db.from('collections').select('id,name').order('name'),
  ]);
  if (error) throw new Error('Unable to load the painting. Please try again.');
  if (!data) notFound();
  if (collections.error) throw new Error('Unable to load collections.');
  const painting = editorPainting(data);
  return (
    <section className="page-section editor">
      <Inactivity />
      <Link href="/admin" className="text-link">← Your paintings</Link>
      <PaintingForm key={id} painting={painting} collections={collections.data ?? []} />
    </section>
  );
}
