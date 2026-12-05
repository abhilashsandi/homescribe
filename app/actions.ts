'use server';

import { revalidatePath } from 'next/cache';
import { approveDraft } from '@/lib/approve';
import { toHaConfig, newAutomationId } from '@/lib/automation/draft';
import { describeDraft } from '@/lib/automation/describe';
import { hasErrors, isSensitive, type Issue } from '@/lib/automation/validate';
import { lineDiff, toYaml, type DiffLine } from '@/lib/automation/yamldiff';
import { draftAutomation } from '@/lib/generate';
import { generator, haClient } from '@/lib/server/ha';

export type DraftState =
  | { status: 'idle' }
  | { status: 'error'; message: string; request: string; targetId: string | null }
  | {
      status: 'ready';
      request: string;
      targetId: string | null;
      draftJson: string;
      summary: ReturnType<typeof describeDraft>;
      assumptions: string[];
      issues: Issue[];
      yaml: string;
      diff: DiffLine[];
      blocked: boolean;
      sensitive: boolean;
      attempts: number;
      generator: string;
    };

export type ApproveState = { status: 'idle' } | { status: 'saved'; alias: string; created: boolean } | { status: 'error'; message: string; issues?: Issue[] };

const MAX_REQUEST = 1000;

export async function draftAction(_prev: DraftState, form: FormData): Promise<DraftState> {
  const request = String(form.get('request') ?? '').trim().slice(0, MAX_REQUEST);
  const target = String(form.get('target') ?? 'new');
  const targetId = target === 'new' ? null : target;
  if (!request) return { status: 'error', message: 'Describe what the automation should do.', request, targetId };

  try {
    const client = haClient();
    const [home, existing] = await Promise.all([client.loadHome(), targetId ? client.getAutomation(targetId) : Promise.resolve(null)]);
    if (targetId && !existing) return { status: 'error', message: 'That automation was not found.', request, targetId };

    const result = await draftAutomation(request, home, generator(), { existing: existing ? toYaml(existing) : null });
    const config = toHaConfig(result.draft, targetId ?? newAutomationId(0));
    const yaml = toYaml(targetId ? config : { ...config, id: '(assigned on save)' });
    return {
      status: 'ready',
      request,
      targetId,
      draftJson: JSON.stringify(result.draft),
      summary: describeDraft(result.draft, home),
      assumptions: result.draft.assumptions,
      issues: result.issues,
      yaml,
      diff: lineDiff(toYaml(existing), yaml),
      blocked: hasErrors(result.issues),
      sensitive: isSensitive(result.draft),
      attempts: result.attempts,
      generator: result.generator,
    };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : 'Drafting failed.', request, targetId };
  }
}

export async function approveAction(_prev: ApproveState, form: FormData): Promise<ApproveState> {
  const target = String(form.get('target') ?? '');
  try {
    const res = await approveDraft(haClient(), {
      draftJson: String(form.get('draft') ?? ''),
      targetId: target && target !== 'new' ? target : null,
      confirmSensitive: form.get('confirm_sensitive') === 'on',
    });
    if (!res.ok) return { status: 'error', message: res.message, issues: res.issues };
    revalidatePath('/');
    return { status: 'saved', alias: res.config.alias, created: res.created };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : 'Saving failed.' };
  }
}
