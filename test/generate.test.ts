import { describe, expect, it } from 'vitest';
import type { Draft } from '../lib/automation/draft';
import { draftAutomation, homeContext, userPrompt, type Generator } from '../lib/generate';
import { exampleGenerator, EXAMPLES } from '../lib/examples';
import { base, home } from './helpers';

function scripted(...drafts: Draft[]): Generator & { calls: Parameters<Generator['draft']>[0][] } {
  const calls: Parameters<Generator['draft']>[0][] = [];
  return {
    name: 'scripted',
    calls,
    async draft(input) {
      calls.push(input);
      const d = drafts[calls.length - 1];
      if (!d) throw new Error('no more drafts');
      return d;
    },
  };
}

describe('draftAutomation', () => {
  it('feeds validation errors back once and accepts the fix', async () => {
    const bad = base({ actions: [{ kind: 'service', service: 'light.turn_on', entity_ids: ['light.hall'], data: [] }] });
    const good = base();
    const gen = scripted(bad, good);
    const res = await draftAutomation('hall light at 7', home(), gen);
    expect(res.attempts).toBe(2);
    expect(res.issues).toEqual([]);
    expect(gen.calls[0]!.feedback).toBeNull();
    expect(gen.calls[1]!.feedback?.[0]?.message).toMatch(/light\.hall does not exist/);
    expect(userPrompt(gen.calls[1]!)).toMatch(/failed validation[\s\S]*light\.hall/);
  });

  it('stops after one repair and returns the remaining errors', async () => {
    const bad = base({ actions: [{ kind: 'service', service: 'light.turn_on', entity_ids: ['light.nope'], data: [] }] });
    const gen = scripted(bad, bad, bad);
    const res = await draftAutomation('x', home(), gen);
    expect(gen.calls).toHaveLength(2);
    expect(res.issues.some((i) => i.severity === 'error')).toBe(true);
  });

  it('passes the existing automation through for edits', async () => {
    const gen = scripted(base());
    await draftAutomation('x', home(), gen, { existing: 'alias: Porch\n' });
    expect(userPrompt(gen.calls[0]!)).toContain('<existing>\nalias: Porch');
  });

  it('rejects generator output that does not match the schema', async () => {
    const gen: Generator = { name: 'broken', draft: async () => ({ alias: '' }) as unknown as Draft };
    await expect(draftAutomation('x', home(), gen)).rejects.toThrow();
  });
});

describe('homeContext', () => {
  it('lists entities with areas and services with fields, and skips automations', () => {
    const ctx = homeContext(home());
    expect(ctx).toContain('light.hallway | Hallway light | area: Hallway');
    expect(ctx).toContain('light.turn_on(brightness_pct, color_temp_kelvin, transition)');
    expect(ctx).not.toContain('automation.porch_light_at_sunset');
  });
});

describe('exampleGenerator', () => {
  it('returns copies for exact requests and explains otherwise', async () => {
    const a = await exampleGenerator.draft({ request: EXAMPLES[1]!.request.toUpperCase(), context: '', existing: null, feedback: null });
    a.alias = 'changed';
    expect(EXAMPLES[1]!.draft.alias).toBe('Weekday coffee');
    await expect(exampleGenerator.draft({ request: 'something else', context: '', existing: null, feedback: null })).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });
});
