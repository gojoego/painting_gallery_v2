import { Inactivity } from '../inactivity';
import { adminMetadata } from '@/lib/metadata/page-metadata';
import Link from 'next/link';
import { requireArtist } from '@/lib/db';
import { artistProfile } from '@/lib/profile/artist-profile';
import { PasswordForm } from './password-form';
import { ProfileForm } from './profile-form';

export async function generateMetadata() {
  return adminMetadata('Artist profile');
}

export default async function ProfilePage() {
  await requireArtist();
  const profile = await artistProfile().catch(() => null);
  return (
    <section className="page-section editor"><Inactivity />
      <Link className="text-link" href="/admin">← Your paintings</Link>
      <h1>Artist profile</h1>
      {profile ? <ProfileForm name={profile.display_name} biography={profile.biography} version={profile.updated_at} /> : (
        <p role="alert">Unable to load the artist profile. Reload this page to try again.</p>
      )}
      <PasswordForm />
    </section>
  );
}
