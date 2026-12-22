import { pageMetadata } from '@/lib/metadata/page-metadata';
import { pickup } from '@/lib/paintings/painting';
import { publicProfile } from '@/lib/profile/artist-profile';
import { Biography } from './biography';

export async function generateMetadata() {
  return pageMetadata('The artist');
}

export default async function About() {
  const { brand, biography } = await publicProfile();
  return (
    <section className="page-section about">
      <p className="eyebrow">THE ARTIST</p>
      <h1>{brand}</h1>
      <h2>Original art.<br/><em>A personal perspective.</em></h2>
      <Biography text={biography} />
      <p>{pickup}</p>
    </section>
  );
}
