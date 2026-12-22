import Link from 'next/link';
import { adminMetadata } from '@/lib/metadata/page-metadata';

import { LoginForm } from './login-form';

export async function generateMetadata() {
  return adminMetadata('Artist sign in');
}

const configured = () =>
  Boolean(
    process.env.NEON_AUTH_BASE_URL &&
    process.env.NEON_AUTH_COOKIE_SECRET &&
    process.env.NEON_DATA_API_URL,
  );

export default async function Login({
  searchParams,
}: {
  readonly searchParams: Promise<{ denied?: string; reset?: string; expired?: string }>;
}) {
  const params = await searchParams;

  return (
    <section className="login-panel">
      <p className="eyebrow">THE ARTIST’S STUDIO</p>
      <h1>Welcome back.</h1>
      <p>Sign in to manage your paintings.</p>

      {configured() ? (
        <>
          {params.expired === '1' && <p role="status" className="notice">You were signed out after 30 minutes of inactivity. Sign in to continue.</p>}
          {params.reset === '1' && <p role="status" className="success-message">Password reset. Sign in with your new password.</p>}
          <LoginForm />
          <Link className="text-link" href="/admin/recover">Forgot password?</Link>
        </>
      ) : (
        <p className="notice">
          Connect Neon to open your studio. See README.md for
          environment variables and artist account setup.
        </p>
      )}

      {params.denied && (
        <p role="alert">This account is not authorized.</p>
      )}
    </section>
  );
}
