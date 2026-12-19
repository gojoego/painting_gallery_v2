'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { signOut } from './actions';

const idleMs = 30 * 60_000;
const warningMs = 2 * 60_000;
const activityKey = 'studio.lastActivity';
const logoutKey = 'studio.signedOut';
const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'] as const;

type Warning = number | 'pending' | 'failed' | null;

function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function Inactivity({ dashboard = false }: { dashboard?: boolean }) {
  const [warning, setWarning] = useState<Warning>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const stay = useRef(() => {});
  const leave = useRef(() => {});

  useEffect(() => {
    let timer: number;
    let last = Date.now();
    let published = 0;
    let busy = false;
    let retry: boolean | undefined;
    let trailing: number;
    let finished = false;
    const initialLogout = read(logoutKey);
    let channel: BroadcastChannel | undefined;
    try { channel = new BroadcastChannel('studio.idle'); } catch { /* Storage events are sufficient. */ }

    function publish(key: string, value: string) {
      try { localStorage.setItem(key, value); } catch { /* BroadcastChannel still works. */ }
      channel?.postMessage({ key, value });
    }

    function redirect(expired: boolean) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      window.dispatchEvent(new Event('studio:signed-out'));
      location.replace(expired ? '/admin/login?expired=1' : '/admin/login');
    }

    function signedOutElsewhere() {
      const marker = read(logoutKey);
      if (!marker || marker === initialLogout) return false;
      redirect(marker.startsWith('idle:'));
      return true;
    }

    async function end(expired: boolean) {
      if (busy || finished || signedOutElsewhere()) return;
      busy = true;
      retry = undefined;
      clearTimeout(timer);
      setWarning('pending');
      try {
        const response = await fetch('/admin/sign-out', {
          method: 'POST', mode: 'same-origin', redirect: 'error',
          headers: { 'X-Studio-Sign-Out': '1' }, signal: AbortSignal.timeout(15_000),
        });
        if (response.status !== 204) throw new Error();
        publish(logoutKey, (expired ? 'idle:' : 'manual:') + Date.now());
        redirect(expired);
      } catch {
        retry = expired;
        if (!finished) setWarning('failed');
      }
    }

    function sync() {
      if (finished || signedOutElsewhere() || busy) return;
      const now = Date.now();
      const shared = Number(read(activityKey));
      if (shared > last && shared <= now) last = shared;
      clearTimeout(timer);
      const remaining = last + idleMs - now;
      if (remaining <= 0) {
        void end(true);
        return;
      }
      const warn = remaining <= warningMs;
      setWarning(warn ? Math.ceil(remaining / 1000) : null);
      timer = window.setTimeout(sync, warn ? Math.min(1000, remaining) : remaining - warningMs);
    }

    function shareActivity() {
      if (finished || busy || signedOutElsewhere()) return;
      // A queued trailing update may run after sleep. Do not overwrite
      // newer activity from another tab or substitute the wake-up time.
      const shared = Number(read(activityKey));
      if (shared > last && shared <= Date.now()) {
        sync();
        return;
      }
      published = last;
      publish(activityKey, String(last));
      sync();
    }

    function activity(event?: Event) {
      if (busy || finished || (event && dialog.current?.open)) return;
      const now = Date.now();
      if (now >= last + idleMs) {
        sync();
        return;
      }
      last = now;
      clearTimeout(trailing);
      if (!event || now - published >= 1000) shareActivity();
      else trailing = window.setTimeout(shareActivity, 1000 - (now - published));
    }

    function receive(key: string | null, value: string | null) {
      if (finished || typeof value !== 'string' || !value) return;
      if (key === logoutKey && value !== initialLogout) redirect(value.startsWith('idle:'));
      if (key === activityKey && Number(value) > last && Number(value) <= Date.now()) {
        last = Number(value);
        sync();
      }
    }
    const storage = (event: StorageEvent) => receive(event.key, event.newValue);
    if (channel) channel.onmessage = event => receive(event.data?.key, event.data?.value);
    stay.current = () => activity();
    leave.current = () => {
      // A failed sign-out stays locked until a deliberate retry.
      if (retry !== undefined) busy = false;
      void end(retry ?? Date.now() >= last + idleMs);
    };
    activity();
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    window.addEventListener('storage', storage);
    window.addEventListener('pageshow', sync);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      clearTimeout(trailing);
      channel?.close();
      channel = undefined;
      for (const event of events) window.removeEventListener(event, activity);
      window.removeEventListener('storage', storage);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const open = warning !== null;
  useEffect(() => {
    const element = dialog.current!;
    if (open) element.showModal();
    else element.close();
  }, [open]);

  return (
    <>
      {dashboard && (
        <form action={signOut} onSubmit={event => { event.preventDefault(); leave.current(); }}>
          <Button variant="outline" disabled={open}>Sign out</Button>
        </form>
      )}
      <dialog ref={dialog} aria-labelledby="idle-title" aria-describedby={typeof warning === 'number' ? 'idle-description idle-countdown' : 'idle-description'}
        onCancel={event => event.preventDefault()}
        className="m-auto max-w-sm rounded-lg bg-white p-6 backdrop:bg-stone-950/90">
        <h2 id="idle-title" className="text-2xl">{typeof warning === 'number' ? 'Still working?' : warning === 'failed' ? 'Sign-out failed' : 'Signing out'}</h2>
        <p id="idle-description">Signing out will discard any unsaved changes, including selected images.</p>
        {typeof warning === 'number' && (
          <p id="idle-countdown" className="my-4">Automatic sign-out in <span role="timer" className="tabular-nums">
            {Math.floor(warning / 60)}:{String(warning % 60).padStart(2, '0')}
          </span></p>
        )}
        {warning === 'failed' && <p role="alert" className="error-message">
          Sign-out could not be confirmed. Your session may still be active. Check your connection and retry.
        </p>}
        <div className="mt-4 flex flex-wrap gap-3">
          {typeof warning === 'number' && <Button type="button" onClick={() => stay.current()}>Stay signed in</Button>}
          <Button type="button" variant="outline" disabled={warning === 'pending'} onClick={() => leave.current()}>
            {warning === 'failed' ? 'Retry sign out' : warning === 'pending' ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </dialog>
    </>
  );
}
