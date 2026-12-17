import Link from 'next/link';
import { requireArtist } from '@/lib/db';
import { artistProfile } from '@/lib/artist-profile';
import { ProfileForm } from './profile-form';

export const metadata = { title: 'Artist profile', robots: { index: false, follow: false } };

export default async function ProfilePage() {
  await requireArtist();
  const profile = await artistProfile();
  return (
    <section className="page-section editor">
      <Link className="text-link" href="/admin">← Your paintings</Link>
      <h1>Artist profile</h1>
      <ProfileForm name={profile.display_name} />
    </section>
  );
}
