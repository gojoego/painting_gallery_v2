import { getAuth } from '@/lib/auth/server';

type AuthGet = ReturnType<
  ReturnType<typeof getAuth>['handler']
>['GET'];

export const GET: AuthGet = (...args) =>
  getAuth().handler().GET(...args);