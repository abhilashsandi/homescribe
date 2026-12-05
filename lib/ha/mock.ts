import type { AutomationConfig, Entity, HaClient, ServiceRegistry } from './types';

export type HomeFixture = { name: string; entities: Entity[]; services: ServiceRegistry; automations: AutomationConfig[] };

/** In-memory Home Assistant for the demo and tests. Saves are kept in memory and recorded. */
export function mockHaClient(fixture: HomeFixture): HaClient & { saved: AutomationConfig[] } {
  const automations = new Map(fixture.automations.map((a) => [a.id, structuredClone(a)]));
  const saved: AutomationConfig[] = [];
  return {
    kind: 'demo',
    saved,
    async loadHome() {
      return { name: fixture.name, entities: fixture.entities, services: fixture.services };
    },
    async listAutomations() {
      return [...automations.values()].map(({ id, alias }) => ({ id, alias }));
    },
    async getAutomation(id) {
      return structuredClone(automations.get(id) ?? null);
    },
    async saveAutomation(config) {
      automations.set(config.id, structuredClone(config));
      saved.push(structuredClone(config));
    },
  };
}
