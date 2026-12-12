import 'server-only';
import { createClient } from '@neon/neon-js';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth/server';

export async function requireArtist() {
    if (typeof auth.token !== 'function') {
    throw new TypeError('Neon Auth token method is unavailable.');
    }

    const { data: tokenData, error: authError } = await auth.token();

    if (authError || !tokenData?.token) {
        redirect('/admin/login');
    }

  const token = tokenData.token;

  const db = createClient({
    dataApi: {
      url: process.env.NEON_DATA_API_URL!,
      getToken: () => Promise.resolve(token),
    },
  });

  const { data, error } = await db.rpc('is_artist');

  if (error) {
    throw new Error('Unable to verify artist access.');
  }

  if (data !== true) {
    redirect('/admin/login?denied=1');
  }

  return db;
}