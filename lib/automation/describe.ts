import { nameOf, type Home } from '../ha/types';
import type { Draft } from './draft';

const DAY: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

/** Plain-English reading of a draft, using friendly names, for the approval screen. */
export function describeDraft(draft: Draft, home: Home): { when: string[]; onlyIf: string[]; then: string[] } {
  const names = new Map(home.entities.map((e) => [e.entity_id, nameOf(e)]));
  const n = (id: string) => names.get(id) ?? id;
  const dur = (s: number | null) => (s ? ` for ${s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} s`}` : '');
  const range = (above: number | null, below: number | null) =>
    [above !== null ? `above ${above}` : null, below !== null ? `below ${below}` : null].filter(Boolean).join(' and ');

  const when = draft.triggers.map((t) => {
    switch (t.kind) {
      case 'state':
        return `${t.entity_ids.map(n).join(' or ')} ${t.to ? `changes to ${t.to}` : 'changes'}${t.from ? ` from ${t.from}` : ''}${dur(t.for_seconds)}`;
      case 'numeric_state':
        return `${n(t.entity_id)} goes ${range(t.above, t.below)}${dur(t.for_seconds)}`;
      case 'time':
        return `At ${t.at}`;
      case 'sun':
        return t.offset_minutes === 0 ? `At ${t.event}` : `${Math.abs(t.offset_minutes)} min ${t.offset_minutes < 0 ? 'before' : 'after'} ${t.event}`;
    }
  });
  const onlyIf = draft.conditions.map((c) => {
    switch (c.kind) {
      case 'state':
        return `${n(c.entity_id)} is ${c.state}`;
      case 'numeric_state':
        return `${n(c.entity_id)} is ${range(c.above, c.below)}`;
      case 'time':
        return [c.after && `after ${c.after}`, c.before && `before ${c.before}`, c.weekdays.length && `on ${c.weekdays.map((d) => DAY[d]).join(', ')}`].filter(Boolean).join(', ');
      case 'sun':
        return [c.after && `after ${c.after}`, c.before && `before ${c.before}`].filter(Boolean).join(' and ');
    }
  });
  const then = draft.actions.map((a) => {
    switch (a.kind) {
      case 'service': {
        const data = a.data.length ? ` (${a.data.map((d) => `${d.key} ${d.value}`).join(', ')})` : '';
        return `${a.service}${a.entity_ids.length ? ` on ${a.entity_ids.map(n).join(', ')}` : ''}${data}`;
      }
      case 'delay':
        return `Wait ${dur(a.seconds).replace(' for ', '')}`;
      case 'notify':
        return `Send "${a.message}" with ${a.service}`;
    }
  });
  return { when, onlyIf, then };
}
