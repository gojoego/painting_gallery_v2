import { pageMetadata } from '@/lib/page-metadata';
import { pickup } from '@/lib/painting';
import { artistProfile } from '@/lib/artist-profile';
export async function generateMetadata() {
  return pageMetadata('The artist');
}
export default async function About(){
  const { display_name: artistName } = await artistProfile();
  return <section className="page-section about"><p className="eyebrow">THE ARTIST</p><h1>{artistName}</h1><h2>Original art.<br/><em>A personal perspective.</em></h2><p>Welcome to my collection of original paintings. This is a space to explore the work, take a closer look, and find a painting that speaks to you.</p><p>{pickup}</p></section>;}
