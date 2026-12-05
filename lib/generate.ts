import { nameOf, type Home } from './ha/types';
import { DraftSchema, type Draft } from './automation/draft';
import { hasErrors, validateDraft, type Issue } from './automation/validate';

/** Anything that turns a request plus home context into a draft: Claude, or the offline examples. */
export type Generator = {
  name: string;
  draft: (input: { request: string; context: string; existing: string | null; feedback: Issue[] | null }) => Promise<Draft>;
};

export const SYSTEM = `You write Home Assistant automations from a plain-English request.

Rules:
- Use only entity ids and services listed in <home>. Never invent an id. If nothing fits, leave it out and say so in "unresolved".
- Prefer the simplest triggers. Use a condition only when the request implies one ("only when", "if", "unless").
- Use "single" mode unless the request implies re-triggering (motion lights usually want "restart").
- Record every guess you made, such as which of two similar lights was meant, in "assumptions".
- Service data values are strings; numbers like brightness go in as "40".
- Times are 24-hour HH:MM.
- When <existing> is given, change that automation as asked and keep everything the request does not mention.
- Unlocking doors or opening the garage is allowed only when the request asks for it explicitly.`;

/** Compact, line-per-item listing of what the model may use. Hidden and disabled entities are already filtered. */
export function homeContext(home: Home): string {
  const entities = home.entities
    .filter((e) => !e.entity_id.startsWith('automation.'))
    .map((e) => `${e.entity_id} | ${nameOf(e)} | area: ${e.area ?? '-'} | state: ${e.state}`)
    .join('\n');
  const services = Object.entries(home.services)
    .flatMap(([d, svcs]) => Object.entries(svcs).map(([s, def]) => `${d}.${s}(${def.fields.join(', ')})`))
    .join('\n');
  return `<home name="${home.name}">\n<entities>\n${entities}\n</entities>\n<services>\n${services}\n</services>\n</home>`;
}

export type DraftResult = { draft: Draft; issues: Issue[]; attempts: number; generator: string };

/**
 * Drafts, validates against the real home, and if there are errors gives the model one chance to
 * fix them with the exact validation messages. Whatever comes back is shown; errors block saving.
 */
export async function draftAutomation(
  request: string,
  home: Home,
  generator: Generator,
  opts: { existing?: string | null; maxRepairs?: number } = {},
): Promise<DraftResult> {
  const context = homeContext(home);
  const existing = opts.existing ?? null;
  const maxRepairs = opts.maxRepairs ?? 1;
  let draft = DraftSchema.parse(await generator.draft({ request, context, existing, feedback: null }));
  let issues = validateDraft(draft, home);
  let attempts = 1;
  while (hasErrors(issues) && attempts <= maxRepairs) {
    draft = DraftSchema.parse(await generator.draft({ request, context, existing, feedback: issues.filter((i) => i.severity === 'error') }));
    issues = validateDraft(draft, home);
    attempts++;
  }
  return { draft, issues, attempts, generator: generator.name };
}

export function userPrompt(input: { request: string; context: string; existing: string | null; feedback: Issue[] | null }) {
  const parts = [input.context];
  if (input.existing) parts.push(`<existing>\n${input.existing}</existing>`);
  parts.push(`<request>${input.request}</request>`);
  if (input.feedback?.length)
    parts.push(`Your previous draft failed validation. Fix these and keep everything else:\n${input.feedback.map((i) => `- ${i.path}: ${i.message}`).join('\n')}`);
  return parts.join('\n\n');
}
