import Link from 'next/link';
import { adminMetadata } from '@/lib/metadata/page-metadata';
import { RecoveryForm } from './recovery-form';

export const dynamic = 'force-dynamic';
export function generateMetadata() {
  return adminMetadata('Reset password');
}

export default function Recover() {
  return (
    <section className="login-panel">
      <h1>Reset password</h1>
      <p>Enter the email you use to sign in to the studio.</p>
      <RecoveryForm />
      <Link className="text-link mt-6 inline-block" href="/admin/login">Back to sign in</Link>
    </section>
  );
}
