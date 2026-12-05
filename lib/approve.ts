import { DraftSchema, newAutomationId, toHaConfig } from './automation/draft';
import { hasErrors, isSensitive, validateDraft, type Issue } from './automation/validate';
import type { AutomationConfig, HaClient } from './ha/types';

export type ApproveInput = { draftJson: string; targetId: string | null; confirmSensitive: boolean };
export type ApproveResult = { ok: true; config: AutomationConfig; created: boolean } | { ok: false; message: string; issues?: Issue[] };

/**
 * The only path that writes to Home Assistant. It does not trust anything the browser sent:
 * it re-parses the draft, re-validates it against a fresh read of the home, and requires an
 * explicit confirmation for lock and garage actions.
 */
export async function approveDraft(client: HaClient, input: ApproveInput): Promise<ApproveResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(input.draftJson);
  } catch {
    return { ok: false, message: 'The draft could not be read. Draft it again.' };
  }
  const parsed = DraftSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: 'The draft is not a valid automation. Draft it again.' };
  const draft = parsed.data;

  const home = await client.loadHome();
  const issues = validateDraft(draft, home);
  if (hasErrors(issues)) return { ok: false, message: 'The draft no longer matches your home. Fix the errors first.', issues };
  if (isSensitive(draft) && !input.confirmSensitive) return { ok: false, message: 'This automation unlocks or opens something. Confirm it explicitly to save.' };

  let created = true;
  if (input.targetId) {
    const existing = await client.getAutomation(input.targetId);
    if (!existing) return { ok: false, message: 'The automation you were editing no longer exists.' };
    created = false;
  }
  const config = toHaConfig(draft, input.targetId ?? newAutomationId());
  await client.saveAutomation(config);
  return { ok: true, config, created };
}
