import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import { haWebSocket, liveHaClient } from '../lib/ha/live';

const TOKEN = 'test-token';
const saved: Record<string, unknown> = {};
let server: Server;
let wss: WebSocketServer;
let base: string;

const results: Record<string, unknown> = {
  get_states: [
    { entity_id: 'light.desk', state: 'on', attributes: { friendly_name: 'Desk lamp' } },
    { entity_id: 'light.hidden', state: 'off', attributes: {} },
    { entity_id: 'sensor.cpu', state: '41', attributes: { friendly_name: 'CPU' } },
    { entity_id: 'automation.wake', state: 'on', attributes: { friendly_name: 'Wake up', id: 'wake1' } },
  ],
  get_services: { light: { turn_on: { fields: { brightness_pct: {}, transition: {} } }, turn_off: {} } },
  'config/entity_registry/list': [
    { entity_id: 'light.desk', area_id: null, device_id: 'dev1' },
    { entity_id: 'light.hidden', area_id: null, device_id: null, hidden_by: 'user' },
    { entity_id: 'sensor.cpu', area_id: 'office', device_id: null },
  ],
  'config/device_registry/list': [{ id: 'dev1', area_id: 'office' }],
  'config/area_registry/list': [{ area_id: 'office', name: 'Office' }],
  get_config: { location_name: 'Test home' },
};

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(401).end();
    const m = req.url?.match(/^\/api\/config\/automation\/config\/(.+)$/);
    if (!m) return res.writeHead(404).end();
    if (req.method === 'GET') {
      const a = saved[m[1]!];
      return a ? res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(a)) : res.writeHead(404).end();
    }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      saved[m[1]!] = JSON.parse(body);
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"result":"ok"}');
    });
  });
  wss = new WebSocketServer({ server, path: '/api/websocket' });
  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'auth_required', ha_version: '2026.12.0' }));
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'auth') ws.send(JSON.stringify({ type: msg.access_token === TOKEN ? 'auth_ok' : 'auth_invalid' }));
      else if (msg.type in results) ws.send(JSON.stringify({ id: msg.id, type: 'result', success: true, result: results[msg.type] }));
      else ws.send(JSON.stringify({ id: msg.id, type: 'result', success: false, error: { code: 'unknown_command', message: 'Unknown command.' } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  for (const c of wss.clients) c.terminate();
  await new Promise<void>((r) => wss.close(() => r()));
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
});

describe('haWebSocket', () => {
  it('authenticates and correlates command results by id', async () => {
    const s = await haWebSocket(base, TOKEN);
    const [cfg, areas] = await Promise.all([s.command<{ location_name: string }>('get_config'), s.command<unknown[]>('config/area_registry/list')]);
    expect(cfg.location_name).toBe('Test home');
    expect(areas).toHaveLength(1);
    await expect(s.command('nope')).rejects.toThrow('Unknown command.');
    s.close();
  });
  it('rejects a bad token', async () => {
    await expect(haWebSocket(base, 'wrong')).rejects.toThrow(/rejected the access token/);
  });
});

describe('liveHaClient', () => {
  const client = () => liveHaClient(base, TOKEN);

  it('loads entities with areas from entity or device registry, skipping hidden ones', async () => {
    const home = await client().loadHome();
    expect(home.name).toBe('Test home');
    expect(home.entities.map((e) => [e.entity_id, e.area])).toEqual([
      ['light.desk', 'Office'],
      ['sensor.cpu', 'Office'],
      ['automation.wake', null],
    ]);
    expect(home.services.light).toEqual({ turn_on: { fields: ['brightness_pct', 'transition'] }, turn_off: { fields: [] } });
  });

  it('lists automations that have config ids', async () => {
    expect(await client().listAutomations()).toEqual([{ id: 'wake1', alias: 'Wake up' }]);
  });

  it('saves and reads back through the REST config API', async () => {
    const config = { id: 'abc123', alias: 'X', description: '', mode: 'single' as const, triggers: [], conditions: [], actions: [] };
    await client().saveAutomation(config);
    expect(await client().getAutomation('abc123')).toEqual(config);
    expect(await client().getAutomation('missing')).toBeNull();
  });

  it('refuses ids that could change the request path', async () => {
    expect(await client().getAutomation('../states')).toBeNull();
    await expect(client().saveAutomation({ id: '../x', alias: '', description: '', mode: 'single', triggers: [], conditions: [], actions: [] })).rejects.toThrow(/Invalid/);
  });
});
