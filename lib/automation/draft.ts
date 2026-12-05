import { z } from 'zod';
import type { AutomationConfig } from '../ha/types';

// The draft is what Claude returns. It is a small, typed subset of HA automations, shaped for
// structured outputs (no optional keys, no free-form maps), then converted to HA's own format.

const ids = z.array(z.string()).min(1);
const sec = z.number().int().min(0).max(86_400).nullable();

export const TriggerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('state'), entity_ids: ids, to: z.string().nullable(), from: z.string().nullable(), for_seconds: sec }),
  z.object({ kind: z.literal('numeric_state'), entity_id: z.string(), above: z.number().nullable(), below: z.number().nullable(), for_seconds: sec }),
  z.object({ kind: z.literal('time'), at: z.string().describe('24-hour time, HH:MM or HH:MM:SS') }),
  z.object({ kind: z.literal('sun'), event: z.enum(['sunrise', 'sunset']), offset_minutes: z.number().int().min(-240).max(240) }),
]);

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export const ConditionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('state'), entity_id: z.string(), state: z.string() }),
  z.object({ kind: z.literal('numeric_state'), entity_id: z.string(), above: z.number().nullable(), below: z.number().nullable() }),
  z.object({ kind: z.literal('time'), after: z.string().nullable(), before: z.string().nullable(), weekdays: z.array(z.enum(WEEKDAYS)) }),
  z.object({ kind: z.literal('sun'), after: z.enum(['sunrise', 'sunset']).nullable(), before: z.enum(['sunrise', 'sunset']).nullable() }),
]);

export const ActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('service'),
    service: z.string().describe('domain.service, for example light.turn_on'),
    entity_ids: z.array(z.string()),
    data: z.array(z.object({ key: z.string(), value: z.string() })).describe('Service data as key/value pairs; numbers as strings'),
  }),
  z.object({ kind: z.literal('delay'), seconds: z.number().int().min(1).max(86_400) }),
  z.object({ kind: z.literal('notify'), service: z.string().describe('notify.<target>'), message: z.string().min(1), title: z.string().nullable() }),
]);

export const DraftSchema = z.object({
  alias: z.string().min(1).max(100),
  description: z.string().max(500),
  mode: z.enum(['single', 'restart', 'queued', 'parallel']),
  triggers: z.array(TriggerSchema).min(1),
  conditions: z.array(ConditionSchema),
  actions: z.array(ActionSchema).min(1),
  assumptions: z.array(z.string()).describe('Choices you made that the request did not state, e.g. which light "the hall light" means'),
  unresolved: z.array(z.string()).describe('Parts of the request you could not express with the available entities and services'),
});

export type Draft = z.infer<typeof DraftSchema>;
export type Trigger = z.infer<typeof TriggerSchema>;
export type Condition = z.infer<typeof ConditionSchema>;
export type Action = z.infer<typeof ActionSchema>;

const clean = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as T;
const offset = (m: number) => `${m < 0 ? '-' : ''}${String(Math.floor(Math.abs(m) / 60)).padStart(2, '0')}:${String(Math.abs(m) % 60).padStart(2, '0')}:00`;
const scalar = (v: string): string | number | boolean => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v);

function trigger(t: Trigger): Record<string, unknown> {
  switch (t.kind) {
    case 'state':
      return clean({ trigger: 'state', entity_id: t.entity_ids, from: t.from, to: t.to, for: t.for_seconds ? { seconds: t.for_seconds } : null });
    case 'numeric_state':
      return clean({ trigger: 'numeric_state', entity_id: t.entity_id, above: t.above, below: t.below, for: t.for_seconds ? { seconds: t.for_seconds } : null });
    case 'time':
      return { trigger: 'time', at: t.at };
    case 'sun':
      return { trigger: 'sun', event: t.event, offset: offset(t.offset_minutes) };
  }
}

function condition(c: Condition): Record<string, unknown> {
  switch (c.kind) {
    case 'state':
      return { condition: 'state', entity_id: c.entity_id, state: c.state };
    case 'numeric_state':
      return clean({ condition: 'numeric_state', entity_id: c.entity_id, above: c.above, below: c.below });
    case 'time':
      return clean({ condition: 'time', after: c.after, before: c.before, weekday: c.weekdays.length ? c.weekdays : null });
    case 'sun':
      return clean({ condition: 'sun', after: c.after, before: c.before });
  }
}

function action(a: Action): Record<string, unknown> {
  switch (a.kind) {
    case 'service': {
      const data = Object.fromEntries(a.data.map((d) => [d.key, scalar(d.value)]));
      return clean({ action: a.service, target: a.entity_ids.length ? { entity_id: a.entity_ids } : null, data: a.data.length ? data : null });
    }
    case 'delay':
      return { delay: { seconds: a.seconds } };
    case 'notify':
      return { action: a.service, data: clean({ message: a.message, title: a.title }) };
  }
}

/** Converts a validated draft to the config HA stores (2024.10+ `triggers`/`conditions`/`actions` keys). */
export function toHaConfig(draft: Draft, id: string): AutomationConfig {
  return {
    id,
    alias: draft.alias,
    description: draft.description,
    mode: draft.mode,
    triggers: draft.triggers.map(trigger),
    conditions: draft.conditions.map(condition),
    actions: draft.actions.map(action),
  };
}

export const newAutomationId = (now = Date.now()) => String(now);
