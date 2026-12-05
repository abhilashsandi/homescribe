import { describe, expect, it } from 'vitest';
import { describeDraft } from '../lib/automation/describe';
import { toHaConfig } from '../lib/automation/draft';
import { lineDiff, toYaml } from '../lib/automation/yamldiff';
import { EXAMPLES } from '../lib/examples';
import { demo, home } from './helpers';

describe('describeDraft', () => {
  it('reads the motion example in friendly names', () => {
    const s = describeDraft(EXAMPLES[0]!.draft, home());
    expect(s.when).toEqual(['Hallway motion changes to on']);
    expect(s.onlyIf).toEqual(['after sunset and before sunrise']);
    expect(s.then).toEqual(['light.turn_on on Hallway light (brightness_pct 60)', 'Wait 2 min', 'light.turn_off on Hallway light']);
  });
  it('describes offsets and weekdays', () => {
    expect(describeDraft(EXAMPLES[3]!.draft, home()).when).toEqual(['15 min before sunset']);
    expect(describeDraft(EXAMPLES[1]!.draft, home()).onlyIf).toEqual(['on Mon, Tue, Wed, Thu, Fri']);
  });
});

describe('lineDiff', () => {
  it('shows only the changed lines of an edited automation', async () => {
    const before = (await demo().getAutomation('1700000000001'))!;
    const after = toHaConfig(EXAMPLES[3]!.draft, before.id);
    const diff = lineDiff(toYaml(before), toYaml(after));
    const changed = diff.filter((l) => l.op !== ' ').map((l) => `${l.op}${l.text.trim()}`);
    expect(changed).toEqual(['-offset: 00:00:00', '+offset: -00:15:00', '+data:', '+brightness_pct: 40']);
  });
  it('treats a new automation as all additions', () => {
    const d = lineDiff('', 'a: 1\nb: 2\n');
    expect(d).toEqual([{ op: '+', text: 'a: 1' }, { op: '+', text: 'b: 2' }]);
  });
});
