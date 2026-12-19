import { getAuth } from '@/lib/auth/server';

// A dedicated POST lets the client confirm sign-out before navigating away
// from dirty forms. Never accept cross-origin form posts or a target user.
export async function POST(request: Request) {
  if (request.headers.get('X-Studio-Sign-Out') !== '1' ||
      request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return new Response(null, { status: 403 });
  }
  try {
    const { data, error } = await getAuth().signOut();
    if (!error && data?.success === true) return new Response(null, { status: 204 });
  } catch {
    // Do not expose provider errors or assume the session ended.
  }
  return new Response(null, { status: 503 });
}
