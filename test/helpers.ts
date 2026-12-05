import fixture from '../fixtures/home.json';
import { mockHaClient, type HomeFixture } from '../lib/ha/mock';
import type { Home } from '../lib/ha/types';
import type { Draft } from '../lib/automation/draft';

export const demo = () => mockHaClient(fixture as HomeFixture);
export const home = (): Home => ({ name: fixture.name, entities: (fixture as HomeFixture).entities, services: (fixture as HomeFixture).services });

export const base = (over: Partial<Draft> = {}): Draft => ({
  alias: 'Test',
  description: '',
  mode: 'single',
  triggers: [{ kind: 'time', at: '07:00' }],
  conditions: [],
  actions: [{ kind: 'service', service: 'light.turn_on', entity_ids: ['light.hallway'], data: [] }],
  assumptions: [],
  unresolved: [],
  ...over,
});
