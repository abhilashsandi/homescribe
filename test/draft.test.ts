import { describe, expect, it } from 'vitest';
import { DraftSchema, toHaConfig } from '../lib/automation/draft';
import { EXAMPLES } from '../lib/examples';
import { base } from './helpers';

describe('toHaConfig', () => {
  it('uses the 2024.10+ keys and drops null fields', () => {
    const cfg = toHaConfig(
      base({
        triggers: [{ kind: 'state', entity_ids: ['binary_sensor.front_door'], to: 'on', from: null, for_seconds: 300 }],
        conditions: [{ kind: 'time', after: null, before: '22:00', weekdays: ['sat', 'sun'] }],
        actions: [{ kind: 'service', service: 'light.turn_on', entity_ids: ['light.hallway'], data: [{ key: 'brightness_pct', value: '40' }, { key: 'flash', value: 'true' }] }],
      }),
      'abc',
    );
    expect(cfg.triggers).toEqual([{ trigger: 'state', entity_id: ['binary_sensor.front_door'], to: 'on', for: { seconds: 300 } }]);
    expect(cfg.conditions).toEqual([{ condition: 'time', before: '22:00', weekday: ['sat', 'sun'] }]);
    expect(cfg.actions).toEqual([{ action: 'light.turn_on', target: { entity_id: ['light.hallway'] }, data: { brightness_pct: 40, flash: true } }]);
    expect(cfg.id).toBe('abc');
  });

  it('formats sun offsets, delays and notifications', () => {
    const cfg = toHaConfig(
      base({
        triggers: [{ kind: 'sun', event: 'sunset', offset_minutes: -75 }],
        actions: [
          { kind: 'delay', seconds: 90 },
          { kind: 'notify', service: 'notify.notify', message: 'Hi', title: null },
        ],
      }),
      'x',
    );
    expect(cfg.triggers[0]).toEqual({ trigger: 'sun', event: 'sunset', offset: '-01:15:00' });
    expect(cfg.actions).toEqual([{ delay: { seconds: 90 } }, { action: 'notify.notify', data: { message: 'Hi' } }]);
  });

  it('every example parses against the schema', () => {
    for (const e of EXAMPLES) expect(DraftSchema.safeParse(e.draft).success).toBe(true);
  });
});
