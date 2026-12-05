'use client';

import { Select } from 'radix-ui';
import { useActionState, useState } from 'react';
import { draftAction, type DraftState } from '@/app/actions';
import { Review } from './Review';
import { useHome } from './useHome';

export function Composer({ examples }: { examples: string[] }) {
  const { data } = useHome();
  const [state, action, pending] = useActionState<DraftState, FormData>(draftAction, { status: 'idle' });
  const [request, setRequest] = useState('');
  const [target, setTarget] = useState('new');

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label id="target-label" className="text-sm font-medium">Automation</label>
          <input type="hidden" name="target" value={target} />
          <Select.Root value={target} onValueChange={setTarget}>
            <Select.Trigger aria-labelledby="target-label" className="inline-flex min-w-56 items-center justify-between gap-2 rounded-md border border-line px-3 py-1.5 text-sm">
              <Select.Value />
              <Select.Icon aria-hidden>▾</Select.Icon>
            </Select.Trigger>
            <Select.Portal>
              <Select.Content position="popper" sideOffset={4} className="z-50 rounded-md border border-line bg-panel p-1 shadow-lg">
                <Select.Viewport>
                  <Select.Item value="new" className="cursor-default rounded px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-brand/15">
                    <Select.ItemText>New automation</Select.ItemText>
                  </Select.Item>
                  {(data?.automations ?? []).map((a) => (
                    <Select.Item key={a.id} value={a.id} className="cursor-default rounded px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-brand/15">
                      <Select.ItemText>Edit: {a.alias}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
        </div>
        <label className="block">
          <span className="text-sm font-medium">What should happen?</span>
          <textarea
            name="request"
            required
            maxLength={1000}
            rows={3}
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            placeholder="Turn on the hallway light when there is motion after sunset"
            className="mt-1 w-full rounded-md border border-line bg-transparent px-3 py-2 text-sm"
          />
        </label>
        {data && !data.claude && (
          <div className="text-xs text-muted">
            <p>No ANTHROPIC_API_KEY is set, so the demo drafts these examples only:</p>
            <ul className="mt-1 flex flex-wrap gap-2">
              {examples.map((ex) => (
                <li key={ex}>
                  <button type="button" onClick={() => { setRequest(ex); setTarget(ex.startsWith('Change the porch') ? (data.automations[0]?.id ?? 'new') : 'new'); }} className="rounded-full border border-line px-2.5 py-1 text-left hover:border-brand">
                    {ex}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <button disabled={pending} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? 'Drafting…' : 'Draft automation'}
        </button>
      </form>

      <div aria-live="polite">
        {state.status === 'error' && <p role="alert" className="rounded-md border border-bad/40 bg-bad/10 p-3 text-sm">{state.message}</p>}
        {state.status === 'ready' && <Review key={state.draftJson} draft={state} />}
      </div>
    </div>
  );
}
