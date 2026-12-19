'use client';

import { useSyncExternalStore, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

type View = 'grid' | 'list';
const preferenceKey = 'studio.artworkView';

function readView(): View {
  try {
    return localStorage.getItem(preferenceKey) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function subscribe(update: () => void) {
  window.addEventListener('storage', update);
  window.addEventListener(preferenceKey, update);
  return () => {
    window.removeEventListener('storage', update);
    window.removeEventListener(preferenceKey, update);
  };
}

export function ArtworkView({ create, children }: { create: ReactNode; children: ReactNode }) {
  const stored = useSyncExternalStore(subscribe, readView, (): View => 'grid');
  const [override, setOverride] = useState<View>();
  const view = override ?? stored;

  function select(next: View) {
    try {
      localStorage.setItem(preferenceKey, next);
      // Native storage events only fire in other tabs.
      window.dispatchEvent(new Event(preferenceKey));
      setOverride(undefined);
    } catch {
      setOverride(next);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {create}
        <div role="group" aria-label="Artwork view" className="flex gap-2">
          {(['grid', 'list'] as const).map(option => (
            <Button key={option} type="button" aria-pressed={view === option}
              variant={view === option ? 'default' : 'outline'}
              className="px-3" onClick={() => select(option)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                <path d={option === 'grid'
                  ? 'M1 1h6v6H1zM9 1h6v6H9zM1 9h6v6H1zM9 9h6v6H9z'
                  : 'M1 2h14v2H1zM1 7h14v2H1zM1 12h14v2H1z'} />
              </svg>
              {option === 'grid' ? 'Grid' : 'List'}
            </Button>
          ))}
        </div>
      </div>
      <div className={view === 'grid' ? 'studio-grid' : 'admin-list'}>{children}</div>
    </>
  );
}
