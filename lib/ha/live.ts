import type { AutomationConfig, Entity, HaClient, ServiceRegistry } from './types';

type WsMessage = { id?: number; type: string; success?: boolean; result?: unknown; error?: { code: string; message: string }; ha_version?: string };

export class HaError extends Error {}

/**
 * Minimal Home Assistant WebSocket client: authenticates, then sends commands with incrementing ids.
 * See https://developers.home-assistant.io/docs/api/websocket
 */
export async function haWebSocket(baseUrl: string, token: string, opts: { timeoutMs?: number; WebSocketImpl?: typeof WebSocket } = {}) {
  const url = baseUrl.replace(/^http/, 'ws').replace(/\/$/, '') + '/api/websocket';
  const WS = opts.WebSocketImpl ?? WebSocket;
  const ws = new WS(url);
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  let nextId = 1;
  const timeoutMs = opts.timeoutMs ?? 10_000;

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.close();
      reject(new HaError('Timed out connecting to Home Assistant'));
    }, timeoutMs);
    ws.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new HaError(`Could not connect to ${url}`));
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data)) as WsMessage;
      if (msg.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: token }));
      else if (msg.type === 'auth_ok') {
        clearTimeout(timer);
        resolve();
      } else if (msg.type === 'auth_invalid') {
        clearTimeout(timer);
        ws.close();
        reject(new HaError('Home Assistant rejected the access token'));
      } else if (msg.type === 'result' && msg.id !== undefined) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (!p) return;
        if (msg.success) p.resolve(msg.result);
        else p.reject(new HaError(msg.error?.message ?? 'Command failed'));
      }
    });
  });

  return {
    command<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
      const id = nextId++;
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new HaError(`Timed out waiting for ${type}`));
        }, timeoutMs);
        pending.set(id, {
          resolve: (v) => {
            clearTimeout(timer);
            resolve(v as T);
          },
          reject: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        });
        ws.send(JSON.stringify({ id, type, ...extra }));
      });
    },
    close: () => ws.close(),
  };
}

type RawState = { entity_id: string; state: string; attributes: Record<string, unknown> };
type RawServices = Record<string, Record<string, { fields?: Record<string, unknown> }>>;
type RegistryEntity = { entity_id: string; area_id: string | null; device_id: string | null; hidden_by?: string | null; disabled_by?: string | null };
type Device = { id: string; area_id: string | null };
type Area = { area_id: string; name: string };

/** Live client: reads over WebSocket, saves through the REST config API (what HA's own editor uses). */
export function liveHaClient(baseUrl: string, token: string, opts: { fetchImpl?: typeof fetch; WebSocketImpl?: typeof WebSocket } = {}): HaClient {
  const base = baseUrl.replace(/\/$/, '');
  const doFetch = opts.fetchImpl ?? fetch;
  const rest = async (path: string, init: RequestInit = {}) => {
    const res = await doFetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers } });
    if (res.status === 404) return null;
    if (!res.ok) throw new HaError(`Home Assistant returned ${res.status} for ${path}`);
    return res.json() as Promise<unknown>;
  };
  const withSocket = async <T>(fn: (s: Awaited<ReturnType<typeof haWebSocket>>) => Promise<T>) => {
    const s = await haWebSocket(base, token, { WebSocketImpl: opts.WebSocketImpl });
    try {
      return await fn(s);
    } finally {
      s.close();
    }
  };

  return {
    kind: 'live',
    async loadHome() {
      return withSocket(async (s) => {
        const [states, services, registry, devices, areas, config] = await Promise.all([
          s.command<RawState[]>('get_states'),
          s.command<RawServices>('get_services'),
          s.command<RegistryEntity[]>('config/entity_registry/list'),
          s.command<Device[]>('config/device_registry/list'),
          s.command<Area[]>('config/area_registry/list'),
          s.command<{ location_name?: string }>('get_config'),
        ]);
        const areaName = new Map(areas.map((a) => [a.area_id, a.name]));
        const deviceArea = new Map(devices.map((d) => [d.id, d.area_id]));
        const reg = new Map(registry.map((r) => [r.entity_id, r]));
        const entities: Entity[] = states
          .filter((st) => {
            const r = reg.get(st.entity_id);
            return !r?.hidden_by && !r?.disabled_by;
          })
          .map((st) => {
            const r = reg.get(st.entity_id);
            const areaId = r?.area_id ?? (r?.device_id ? deviceArea.get(r.device_id) : null) ?? null;
            return { entity_id: st.entity_id, state: st.state, attributes: st.attributes, area: areaId ? (areaName.get(areaId) ?? null) : null };
          });
        const registryOut: ServiceRegistry = Object.fromEntries(
          Object.entries(services).map(([domain, svcs]) => [domain, Object.fromEntries(Object.entries(svcs).map(([svc, def]) => [svc, { fields: Object.keys(def.fields ?? {}) }]))]),
        );
        return { name: config.location_name ?? 'Home', entities, services: registryOut };
      });
    },
    async listAutomations() {
      const home = await this.loadHome();
      return home.entities
        .filter((e) => e.entity_id.startsWith('automation.') && typeof e.attributes.id === 'string')
        .map((e) => ({ id: e.attributes.id as string, alias: (e.attributes.friendly_name as string) ?? e.entity_id }));
    },
    async getAutomation(id) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
      return (await rest(`/api/config/automation/config/${id}`)) as AutomationConfig | null;
    },
    async saveAutomation(config) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(config.id)) throw new HaError('Invalid automation id');
      await rest(`/api/config/automation/config/${config.id}`, { method: 'POST', body: JSON.stringify(config) });
    },
  };
}
