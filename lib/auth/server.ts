import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';

function createAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;

  if (!baseUrl || !secret) {
    throw new Error('Neon Auth is not configured.');
  }

  return createNeonAuth({
    baseUrl,
    cookies: { secret },
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  auth ??= createAuth();
  return auth;
}