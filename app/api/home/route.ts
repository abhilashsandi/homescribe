import { nameOf } from '@/lib/ha/types';
import { hasClaude, haClient } from '@/lib/server/ha';

export const dynamic = 'force-dynamic';

/** What the UI shows about the home: entities by area and existing automations. */
export async function GET() {
  try {
    const client = haClient();
    const [home, automations] = await Promise.all([client.loadHome(), client.listAutomations()]);
    return Response.json({
      name: home.name,
      kind: client.kind,
      claude: hasClaude(),
      entities: home.entities
        .filter((e) => !e.entity_id.startsWith('automation.'))
        .map((e) => ({ entity_id: e.entity_id, name: nameOf(e), area: e.area, state: e.state })),
      automations,
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Could not reach Home Assistant' }, { status: 502 });
  }
}
