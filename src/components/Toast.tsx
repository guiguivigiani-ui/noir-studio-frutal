import React from 'react';
import { useStore } from '../context/StoreContext';

export function Toast() {
  const { toastMessage } = useStore();
  if (!toastMessage) return null;

  return (
    <div
      className="fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 border px-5 py-3 text-xs font-medium tracking-wide shadow-lg animate-slide-up"
      style={{
        backgroundColor: 'var(--accent)',
        color: 'var(--accent-fg)',
        borderColor: 'var(--accent)',
      }}
      role="status"
      aria-live="polite"
    >
      {toastMessage}
    </div>
  );
}
