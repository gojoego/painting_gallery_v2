import 'server-only';
import { report } from './observability/report';
import { createClient } from '@neon/neon-js';
import { redirect } from 'next/navigation';
import { getAuth } from '@/lib/auth/server';

export async function requireArtist() {
    const auth = getAuth();
    if (typeof auth.token !== 'function') {
    throw new TypeError('Neon Auth token method is unavailable.');
    }

    const { data: tokenData, error: authError } = await auth.token();

    if (authError && authError.status >= 500) report('auth.provider_failed');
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

export function publicDb() {
  return createClient({
    dataApi: {
      url: process.env.NEON_DATA_API_URL!,
      getToken: async () => {
        const response = await fetch(
          `${process.env.NEON_AUTH_BASE_URL}/token/anonymous`,
          { cache: 'no-store' },
        );

        if (!response.ok) {
          throw new Error('Unable to obtain anonymous token.');
        }

        const data = await response.json();

        if (typeof data.token !== 'string') {
          throw new TypeError('Invalid anonymous token.');
        }

        return data.token;
      },
    },
  });
}

export async function requestDb() {
  const auth = getAuth();
  if (typeof auth.token === 'function') {
    const { data, error } = await auth.token();

    if (error && error.status >= 500) report('auth.provider_failed');
    if (!error && data?.token) {
      const token = data.token;

      return createClient({
        dataApi: {
          url: process.env.NEON_DATA_API_URL!,
          getToken: () => Promise.resolve(token),
        },
      });
    }
  }

  return publicDb();
}