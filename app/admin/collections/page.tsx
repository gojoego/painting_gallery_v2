import Link from 'next/link';
import { requireArtist } from '@/lib/db';
import { adminMetadata } from '@/lib/metadata/page-metadata';
import { Inactivity } from '../inactivity';
import { CollectionForm } from './collection-form';

export const generateMetadata = () => adminMetadata('Manage collections');

export default async function Collections() {
  const db = await requireArtist();
  const { data, error } = await db.from('collections').select('id,name,description,revision').order('name');
  if (error) throw new Error('Unable to load collections.');
  return (
    <section className="page-section editor">
      <Inactivity />
      <Link href="/admin" className="text-link">← Your paintings</Link>
      <h1 className="mt-8">Collections and series</h1>
      <p>Assign paintings in the painting editor. Only collections with published work appear publicly.</p>
      <CollectionForm />
      {data?.map(item => <CollectionForm key={item.id} item={item} />)}
    </section>
  );
}
