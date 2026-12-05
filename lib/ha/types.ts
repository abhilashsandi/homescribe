export type Entity = {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown> & { friendly_name?: string };
  /** Area name from the area registry, when known. */
  area: string | null;
};

/** domain -> service -> field names. Built from HA's `get_services`. */
export type ServiceRegistry = Record<string, Record<string, { fields: string[] }>>;

/** An automation in the shape HA's config API stores (2024.10+ keys). */
export type AutomationConfig = {
  id: string;
  alias: string;
  description: string;
  mode: 'single' | 'restart' | 'queued' | 'parallel';
  triggers: Record<string, unknown>[];
  conditions: Record<string, unknown>[];
  actions: Record<string, unknown>[];
};

export type Home = {
  name: string;
  entities: Entity[];
  services: ServiceRegistry;
};

export type HaClient = {
  /** Where the data comes from, shown in the UI. */
  kind: 'live' | 'demo';
  loadHome: () => Promise<Home>;
  listAutomations: () => Promise<{ id: string; alias: string }[]>;
  getAutomation: (id: string) => Promise<AutomationConfig | null>;
  /** Creates or replaces the automation with this id and reloads automations. */
  saveAutomation: (config: AutomationConfig) => Promise<void>;
};

export const domainOf = (entityId: string) => entityId.split('.')[0] ?? '';
export const nameOf = (e: Entity) => (typeof e.attributes.friendly_name === 'string' ? e.attributes.friendly_name : e.entity_id);
