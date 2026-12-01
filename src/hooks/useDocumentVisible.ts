'use client';

import { useEffect, useState } from 'react';

function readDocumentVisible(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return !document.hidden && document.visibilityState !== 'hidden';
}

export function useDocumentVisible(): boolean {
  const [isVisible, setIsVisible] = useState<boolean>(readDocumentVisible);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const handleVisibilityChange = () => {
      setIsVisible(readDocumentVisible());
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return isVisible;
}
