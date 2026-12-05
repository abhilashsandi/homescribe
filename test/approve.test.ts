import { describe, expect, it } from 'vitest';
import { approveDraft } from '../lib/approve';
import { EXAMPLES } from '../lib/examples';
import { base, demo } from './helpers';

const json = (d: unknown) => JSON.stringify(d);

describe('approveDraft', () => {
  it('saves a valid new automation with a fresh id', async () => {
    const ha = demo();
    const res = await approveDraft(ha, { draftJson: json(EXAMPLES[1]!.draft), targetId: null, confirmSensitive: false });
    expect(res.ok).toBe(true);
    expect(ha.saved).toHaveLength(1);
    expect(ha.saved[0]!.id).toMatch(/^\d+$/);
    expect(ha.saved[0]!.alias).toBe('Weekday coffee');
    expect((await ha.listAutomations()).length).toBe(2);
  });

  it('replaces the automation being edited', async () => {
    const ha = demo();
    const res = await approveDraft(ha, { draftJson: json(EXAMPLES[3]!.draft), targetId: '1700000000001', confirmSensitive: false });
    expect(res).toMatchObject({ ok: true, created: false });
    expect((await ha.getAutomation('1700000000001'))!.triggers[0]).toMatchObject({ offset: '-00:15:00' });
  });

  it('re-validates on the server and refuses drafts with errors', async () => {
    const ha = demo();
    const res = await approveDraft(ha, { draftJson: json(EXAMPLES.at(-1)!.draft), targetId: null, confirmSensitive: false });
    expect(res.ok).toBe(false);
    expect(ha.saved).toHaveLength(0);
  });

  it('refuses tampered or malformed input', async () => {
    const ha = demo();
    expect((await approveDraft(ha, { draftJson: '{', targetId: null, confirmSensitive: false })).ok).toBe(false);
    expect((await approveDraft(ha, { draftJson: json({ alias: 'x' }), targetId: null, confirmSensitive: false })).ok).toBe(false);
    expect((await approveDraft(ha, { draftJson: json(base()), targetId: 'missing', confirmSensitive: false })).ok).toBe(false);
    expect(ha.saved).toHaveLength(0);
  });

  it('needs explicit confirmation to unlock a door', async () => {
    const ha = demo();
    const unlock = base({ actions: [{ kind: 'service', service: 'lock.unlock', entity_ids: ['lock.front_door'], data: [] }] });
    const first = await approveDraft(ha, { draftJson: json(unlock), targetId: null, confirmSensitive: false });
    expect(first).toMatchObject({ ok: false, message: expect.stringMatching(/Confirm it explicitly/) });
    expect((await approveDraft(ha, { draftJson: json(unlock), targetId: null, confirmSensitive: true })).ok).toBe(true);
  });
});
