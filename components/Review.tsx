'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AlertDialog, Tabs } from 'radix-ui';
import { useActionState, useEffect, useRef, useState } from 'react';
import { approveAction, type ApproveState, type DraftState } from '@/app/actions';

type Ready = Extract<DraftState, { status: 'ready' }>;

export function Review({ draft }: { draft: Ready }) {
  const [state, action, pending] = useActionState<ApproveState, FormData>(approveAction, { status: 'idle' });
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (state.status === 'saved') queryClient.invalidateQueries({ queryKey: ['home'] });
  }, [state, queryClient]);

  const errors = draft.issues.filter((i) => i.severity === 'error');
  const warnings = draft.issues.filter((i) => i.severity === 'warning');
  const tab = 'rounded-md px-3 py-1.5 text-sm data-[state=active]:bg-brand data-[state=active]:text-white';

  return (
    <section aria-labelledby="review-h" className="space-y-4 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="review-h" className="font-semibold">Review the draft</h2>
        <p className="text-xs text-muted">
          {draft.generator}
          {draft.attempts > 1 ? `, fixed after validation (${draft.attempts} tries)` : ''}
        </p>
      </div>

      {errors.length > 0 && (
        <div role="alert" className="rounded-md border border-bad/40 bg-bad/10 p-3 text-sm">
          <p className="font-medium">Can&apos;t save yet: {errors.length} problem{errors.length > 1 ? 's' : ''}</p>
          <ul className="mt-1 list-disc pl-5">{errors.map((i, n) => <li key={n}>{i.message}</li>)}</ul>
        </div>
      )}
      {warnings.length > 0 && (
        <ul className="rounded-md border border-warn/40 bg-warn/10 p-3 text-sm">
          {warnings.map((i, n) => <li key={n}>{i.message}</li>)}
        </ul>
      )}

      <Tabs.Root defaultValue="plain">
        <Tabs.List aria-label="Draft views" className="flex gap-1">
          <Tabs.Trigger value="plain" className={tab}>Plain English</Tabs.Trigger>
          <Tabs.Trigger value="yaml" className={tab}>YAML</Tabs.Trigger>
          <Tabs.Trigger value="diff" className={tab}>{draft.targetId ? 'Changes' : 'New file'}</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="plain" className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          {([['When', draft.summary.when], ['Only if', draft.summary.onlyIf], ['Then', draft.summary.then]] as const).map(([title, items]) => (
            <div key={title} className="rounded-md bg-panel p-3">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted">{title}</h3>
              {items.length ? <ol className="mt-1 list-decimal space-y-1 pl-4">{items.map((t, n) => <li key={n}>{t}</li>)}</ol> : <p className="mt-1 text-muted">Always</p>}
            </div>
          ))}
          {draft.assumptions.length > 0 && (
            <div className="sm:col-span-3">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Assumptions</h3>
              <ul className="mt-1 list-disc pl-5">{draft.assumptions.map((a, n) => <li key={n}>{a}</li>)}</ul>
            </div>
          )}
        </Tabs.Content>
        <Tabs.Content value="yaml" className="mt-3">
          <pre className="overflow-auto rounded-md bg-panel p-3 text-xs"><code>{draft.yaml}</code></pre>
        </Tabs.Content>
        <Tabs.Content value="diff" className="mt-3">
          <pre className="overflow-auto rounded-md bg-panel p-3 text-xs" aria-label="Line diff">
            {draft.diff.map((l, n) => (
              <div key={n} className={l.op === '+' ? 'bg-ok/15' : l.op === '-' ? 'bg-bad/15' : ''}>
                <span aria-hidden className="select-none text-muted">{l.op} </span>
                <span className="sr-only">{l.op === '+' ? 'added: ' : l.op === '-' ? 'removed: ' : ''}</span>
                {l.text}
              </div>
            ))}
          </pre>
        </Tabs.Content>
      </Tabs.Root>

      <form ref={formRef} action={action} className="flex flex-wrap items-center gap-4">
        <input type="hidden" name="draft" value={draft.draftJson} />
        <input type="hidden" name="target" value={draft.targetId ?? 'new'} />
        {draft.sensitive && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm_sensitive" required /> I want this automation to unlock or open things
          </label>
        )}
        <AlertDialog.Root open={open} onOpenChange={setOpen}>
          <AlertDialog.Trigger asChild>
            <button type="button" disabled={draft.blocked || pending || state.status === 'saved'} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              {draft.targetId ? 'Save changes' : 'Save to Home Assistant'}
            </button>
          </AlertDialog.Trigger>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 bg-black/40" />
            <AlertDialog.Content className="fixed left-1/2 top-1/2 w-[min(28rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line bg-panel p-5 shadow-xl">
              <AlertDialog.Title className="font-semibold">{draft.targetId ? 'Replace this automation?' : 'Add this automation?'}</AlertDialog.Title>
              <AlertDialog.Description className="mt-2 text-sm text-muted">
                It will be saved to Home Assistant and start running right away. You can turn it off or edit it there.
              </AlertDialog.Description>
              <div className="mt-4 flex justify-end gap-2">
                <AlertDialog.Cancel className="rounded-md border border-line px-3 py-1.5 text-sm">Cancel</AlertDialog.Cancel>
                <AlertDialog.Action onClick={() => formRef.current?.requestSubmit()} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white">
                  Save
                </AlertDialog.Action>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
        {pending && <span className="text-sm text-muted">Saving…</span>}
        {state.status === 'saved' && <p role="status" className="text-sm text-ok">Saved “{state.alias}”{state.created ? ' as a new automation' : ''}.</p>}
        {state.status === 'error' && <p role="alert" className="text-sm text-bad">{state.message}</p>}
      </form>
    </section>
  );
}
