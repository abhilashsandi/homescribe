import { domainOf, nameOf, type Entity, type Home } from '../ha/types';
import type { Draft } from './draft';

export type Issue = { severity: 'error' | 'warning'; path: string; message: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/** States an entity in this domain can take, where the set is fixed. */
const KNOWN_STATES: Record<string, string[]> = {
  light: ['on', 'off'],
  switch: ['on', 'off'],
  binary_sensor: ['on', 'off'],
  input_boolean: ['on', 'off'],
  fan: ['on', 'off'],
  lock: ['locked', 'unlocked', 'locking', 'unlocking', 'jammed', 'open'],
  cover: ['open', 'closed', 'opening', 'closing'],
  sun: ['above_horizon', 'below_horizon'],
  media_player: ['on', 'off', 'playing', 'paused', 'idle', 'standby'],
};

/** Actions that change physical security. They are allowed, but the UI asks for an explicit confirmation. */
export const SENSITIVE_SERVICES = new Set(['lock.unlock', 'lock.open', 'cover.open_cover', 'alarm_control_panel.alarm_disarm']);

function words(s: string) {
  return new Set(s.toLowerCase().replace(/[._]/g, ' ').split(/\W+/).filter(Boolean));
}

/** Closest real entities to an unknown id, by shared words in id and friendly name. */
export function suggestEntities(home: Home, unknown: string, limit = 3): Entity[] {
  const want = words(unknown);
  const domain = domainOf(unknown);
  return home.entities
    .map((e) => {
      const have = words(`${e.entity_id} ${nameOf(e)} ${e.area ?? ''}`);
      let score = [...want].filter((w) => have.has(w)).length;
      if (domainOf(e.entity_id) === domain) score += 0.5;
      return { e, score };
    })
    .filter((x) => x.score >= 1.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.e);
}

/**
 * Checks a draft against the real home: every entity and service must exist, services must match
 * their targets, states must be possible, and times must parse. Errors block saving.
 */
export function validateDraft(draft: Draft, home: Home): Issue[] {
  const issues: Issue[] = [];
  const byId = new Map(home.entities.map((e) => [e.entity_id, e]));
  const err = (path: string, message: string) => issues.push({ severity: 'error', path, message });
  const warn = (path: string, message: string) => issues.push({ severity: 'warning', path, message });

  const entity = (path: string, id: string): Entity | null => {
    const e = byId.get(id);
    if (!e) {
      const hints = suggestEntities(home, id).map((s) => `${s.entity_id} (${nameOf(s)})`);
      err(path, `${id} does not exist in this home${hints.length ? `. Did you mean ${hints.join(' or ')}?` : '.'}`);
      return null;
    }
    return e;
  };
  const stateValue = (path: string, e: Entity | null, value: string | null) => {
    if (!e || value === null) return;
    const allowed = KNOWN_STATES[domainOf(e.entity_id)];
    if (allowed && !allowed.includes(value)) err(path, `${e.entity_id} is never "${value}". Possible states: ${allowed.join(', ')}.`);
  };
  const numeric = (path: string, e: Entity | null, above: number | null, below: number | null) => {
    if (above === null && below === null) err(path, 'Set above, below or both.');
    if (above !== null && below !== null && above >= below) err(path, `above (${above}) must be lower than below (${below}).`);
    if (e && Number.isNaN(Number(e.state))) err(path, `${e.entity_id} does not report a number (its state is "${e.state}").`);
  };
  const time = (path: string, t: string | null) => {
    if (t !== null && !TIME.test(t)) err(path, `"${t}" is not a 24-hour time like 07:30.`);
  };

  draft.triggers.forEach((t, i) => {
    const p = `triggers[${i}]`;
    if (t.kind === 'state') {
      for (const id of t.entity_ids) {
        const e = entity(p, id);
        stateValue(p, e, t.to);
        stateValue(p, e, t.from);
      }
      if (t.to === null && t.from === null) warn(p, 'Fires on every state and attribute change. Set "to" unless that is intended.');
    }
    if (t.kind === 'numeric_state') numeric(p, entity(p, t.entity_id), t.above, t.below);
    if (t.kind === 'time') time(p, t.at);
  });

  draft.conditions.forEach((c, i) => {
    const p = `conditions[${i}]`;
    if (c.kind === 'state') stateValue(p, entity(p, c.entity_id), c.state);
    if (c.kind === 'numeric_state') numeric(p, entity(p, c.entity_id), c.above, c.below);
    if (c.kind === 'time') {
      time(p, c.after);
      time(p, c.before);
      if (c.after === null && c.before === null && c.weekdays.length === 0) err(p, 'A time condition needs after, before or weekdays.');
    }
    if (c.kind === 'sun' && c.after === null && c.before === null) err(p, 'A sun condition needs after or before.');
  });

  draft.actions.forEach((a, i) => {
    const p = `actions[${i}]`;
    if (a.kind === 'delay') return;
    const [domain = '', service = ''] = a.service.split('.');
    const def = home.services[domain]?.[service];
    if (!def) {
      err(p, `The service ${a.service} does not exist in this home.`);
      return;
    }
    if (a.kind === 'notify') {
      if (domain !== 'notify') err(p, `${a.service} is not a notify service.`);
      return;
    }
    if (a.entity_ids.length === 0 && domain !== 'scene') warn(p, `${a.service} has no target entity.`);
    for (const id of a.entity_ids) {
      const e = entity(p, id);
      if (e && domain !== 'homeassistant' && domainOf(id) !== domain) err(p, `${a.service} cannot act on ${id}; use ${domainOf(id)}.* or homeassistant.*.`);
    }
    for (const { key } of a.data) if (!def.fields.includes(key)) err(p, `${a.service} has no field "${key}". Fields: ${def.fields.join(', ') || 'none'}.`);
    if (SENSITIVE_SERVICES.has(a.service)) warn(p, `${a.service} changes the physical security of your home. Check the triggers carefully.`);
  });

  if (draft.unresolved.length) warn('unresolved', `Not covered: ${draft.unresolved.join('; ')}`);
  return issues;
}

export const hasErrors = (issues: Issue[]) => issues.some((i) => i.severity === 'error');
export const isSensitive = (draft: Draft) => draft.actions.some((a) => a.kind === 'service' && SENSITIVE_SERVICES.has(a.service));
