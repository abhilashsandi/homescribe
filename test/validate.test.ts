import { describe, expect, it } from 'vitest';
import { hasErrors, isSensitive, suggestEntities, validateDraft } from '../lib/automation/validate';
import { EXAMPLES } from '../lib/examples';
import { base, home } from './helpers';

const messages = (d: Parameters<typeof validateDraft>[0]) => validateDraft(d, home()).map((i) => `${i.severity}:${i.message}`);

describe('validateDraft', () => {
  it('passes the clean examples', () => {
    for (const e of EXAMPLES.slice(0, 4)) expect(hasErrors(validateDraft(e.draft, home())), e.request).toBe(false);
  });

  it('rejects an entity the home does not have and suggests close ones', () => {
    const issues = validateDraft(base({ actions: [{ kind: 'service', service: 'light.turn_on', entity_ids: ['light.hall'], data: [] }] }), home());
    expect(issues[0]?.message).toMatch(/light\.hall does not exist/);
    expect(issues[0]?.message).toMatch(/light\.hallway/);
  });

  it('flags the patio heater example, which names a missing switch', () => {
    const last = EXAMPLES.at(-1)!;
    expect(messages(last.draft).join('\n')).toMatch(/switch\.patio_heater does not exist/);
  });

  it('checks states, service domains, fields and times', () => {
    const out = messages(
      base({
        triggers: [
          { kind: 'state', entity_ids: ['lock.front_door'], to: 'open_wide', from: null, for_seconds: null },
          { kind: 'time', at: '7pm' },
        ],
        conditions: [{ kind: 'numeric_state', entity_id: 'sensor.outdoor_temperature', above: 10, below: 5 }],
        actions: [
          { kind: 'service', service: 'light.turn_on', entity_ids: ['switch.coffee_maker'], data: [{ key: 'speed', value: '3' }] },
          { kind: 'service', service: 'light.blink', entity_ids: ['light.hallway'], data: [] },
        ],
      }),
    ).join('\n');
    expect(out).toMatch(/never "open_wide"/);
    expect(out).toMatch(/"7pm" is not a 24-hour time/);
    expect(out).toMatch(/above \(10\) must be lower than below \(5\)/);
    expect(out).toMatch(/light\.turn_on cannot act on switch\.coffee_maker/);
    expect(out).toMatch(/has no field "speed"/);
    expect(out).toMatch(/light\.blink does not exist/);
  });

  it('rejects numeric checks on non-numeric entities', () => {
    expect(messages(base({ triggers: [{ kind: 'numeric_state', entity_id: 'light.hallway', above: 1, below: null, for_seconds: null }] })).join()).toMatch(/does not report a number/);
  });

  it('warns on broad state triggers, unresolved parts and security actions', () => {
    const d = base({
      triggers: [{ kind: 'state', entity_ids: ['person.alex'], to: null, from: null, for_seconds: null }],
      actions: [{ kind: 'service', service: 'lock.unlock', entity_ids: ['lock.front_door'], data: [] }],
      unresolved: ['no doorbell camera'],
    });
    const issues = validateDraft(d, home());
    expect(hasErrors(issues)).toBe(false);
    expect(issues.map((i) => i.message).join('\n')).toMatch(/every state[\s\S]*physical security[\s\S]*no doorbell camera/);
    expect(isSensitive(d)).toBe(true);
  });

  it('requires notify actions to use a notify service', () => {
    expect(messages(base({ actions: [{ kind: 'notify', service: 'light.turn_on', message: 'x', title: null }] })).join()).toMatch(/not a notify service/);
  });
});

describe('suggestEntities', () => {
  it('matches on friendly names and areas', () => {
    expect(suggestEntities(home(), 'light.kitchen').map((e) => e.entity_id)).toContain('light.kitchen_ceiling');
    expect(suggestEntities(home(), 'switch.coffee').map((e) => e.entity_id)[0]).toBe('switch.coffee_maker');
  });
});
