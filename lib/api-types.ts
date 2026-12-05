export type HomeSummary = {
  name: string;
  kind: 'live' | 'demo';
  claude: boolean;
  entities: { entity_id: string; name: string; area: string | null; state: string }[];
  automations: { id: string; alias: string }[];
};
