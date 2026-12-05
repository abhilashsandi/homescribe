'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { useHome } from './useHome';

/** Searchable list of the entities the drafts may use, grouped by area. */
export function EntityList() {
  const { data, isPending, error } = useHome();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q.trim().toLowerCase());
  const groups = useMemo(() => {
    const hits = (data?.entities ?? []).filter((e) => !query || `${e.entity_id} ${e.name} ${e.area ?? ''}`.toLowerCase().includes(query));
    const byArea = new Map<string, typeof hits>();
    for (const e of hits) byArea.set(e.area ?? 'No area', [...(byArea.get(e.area ?? 'No area') ?? []), e]);
    return [...byArea.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data, query]);

  return (
    <section aria-labelledby="entities-h" className="rounded-xl border border-line p-4">
      <h2 id="entities-h" className="text-sm font-semibold">Your entities</h2>
      <p className="mt-1 text-xs text-muted">Drafts may only use these.</p>
      <label className="mt-3 block text-xs">
        <span className="sr-only">Search entities</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search entities" className="w-full rounded-md border border-line bg-transparent px-2 py-1.5 text-sm" />
      </label>
      {isPending && <p className="mt-3 text-sm text-muted">Loading…</p>}
      {error && <p className="mt-3 text-sm text-bad">{error.message}</p>}
      <div className="mt-3 max-h-[28rem] space-y-3 overflow-auto pr-1">
        {groups.map(([area, items]) => (
          <div key={area}>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted">{area}</h3>
            <ul className="mt-1 space-y-0.5">
              {items.map((e) => (
                <li key={e.entity_id} className="flex justify-between gap-2 text-sm">
                  <span title={e.entity_id}>{e.name}</span>
                  <code className="truncate text-xs text-muted">{e.entity_id}</code>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
