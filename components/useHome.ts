'use client';

import { useQuery } from '@tanstack/react-query';
import type { HomeSummary } from '@/lib/api-types';

export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: async (): Promise<HomeSummary> => {
      const res = await fetch('/api/home');
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'Could not load your home');
      return body as HomeSummary;
    },
  });
}
