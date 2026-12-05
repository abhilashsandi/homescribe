import 'server-only';
import fixture from '../../fixtures/home.json';
import { liveHaClient } from '../ha/live';
import { mockHaClient, type HomeFixture } from '../ha/mock';
import type { HaClient } from '../ha/types';
import { claudeGenerator } from './claude';
import { exampleGenerator } from '../examples';
import type { Generator } from '../generate';

const g = globalThis as unknown as { __homescribeDemo?: HaClient };

/** Live Home Assistant when HA_URL and HA_TOKEN are set; otherwise an in-memory demo home that resets on restart. */
export function haClient(): HaClient {
  const url = process.env.HA_URL;
  const token = process.env.HA_TOKEN;
  if (url && token) return liveHaClient(url, token);
  g.__homescribeDemo ??= mockHaClient(fixture as HomeFixture);
  return g.__homescribeDemo;
}

export const hasClaude = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const generator = (): Generator => (hasClaude() ? claudeGenerator() : exampleGenerator);
