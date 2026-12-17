import { artistProfile } from '@/lib/artist-profile';
export default async function Loading(){
  const { display_name: artistName } = await artistProfile();
  return <section className="page-section" role="status"><p className="eyebrow">{artistName.toUpperCase()}</p><h2>Loading the collection…</h2></section>;}
