import { describe, expect, it } from 'vitest';
import { claudeGenerator } from '../lib/server/claude';
import { EXAMPLES } from '../lib/examples';

type Parse = (req: Record<string, unknown>) => Promise<{ stop_reason: string; parsed_output: unknown }>;
const fake = (parse: Parse) => ({ beta: { messages: { parse } } }) as never;
const input = { request: 'r', context: '<home/>', existing: null, feedback: null };

describe('claudeGenerator', () => {
  it('sends the home context and structured-output format, and returns the parsed draft', async () => {
    let seen: Record<string, unknown> = {};
    const gen = claudeGenerator(fake(async (req) => {
      seen = req;
      return { stop_reason: 'end_turn', parsed_output: EXAMPLES[0]!.draft };
    }));
    expect(await gen.draft(input)).toEqual(EXAMPLES[0]!.draft);
    expect(seen.model).toBe('claude-opus-5-5');
    expect(JSON.stringify(seen.messages)).toContain('<home/>');
    expect((seen.output_config as { format: unknown }).format).toBeTruthy();
  });
  it('reports refusals and empty output', async () => {
    await expect(claudeGenerator(fake(async () => ({ stop_reason: 'refusal', parsed_output: null }))).draft(input)).rejects.toThrow(/declined/);
    await expect(claudeGenerator(fake(async () => ({ stop_reason: 'max_tokens', parsed_output: null }))).draft(input)).rejects.toThrow(/max_tokens/);
  });
});
