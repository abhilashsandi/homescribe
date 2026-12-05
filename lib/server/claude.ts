import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { DraftSchema } from '../automation/draft';
import { SYSTEM, userPrompt, type Generator } from '../generate';

export const MODEL = process.env.ANTHROPIC_MODEL ?? 'claude-opus-5-5';

/** Draft generator backed by Claude structured outputs, so the reply always parses as a Draft. */
export function claudeGenerator(client: Pick<Anthropic, 'beta'> = new Anthropic()): Generator {
  return {
    name: `claude:${MODEL}`,
    async draft(input) {
      const res = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 4096,
        system: SYSTEM,
        messages: [{ role: 'user', content: userPrompt(input) }],
        output_config: { effort: 'medium', format: betaZodOutputFormat(DraftSchema) },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
      if (res.stop_reason === 'refusal') throw new Error('Claude declined to draft this automation.');
      if (!res.parsed_output) throw new Error(`No draft came back (stop_reason: ${res.stop_reason}).`);
      return res.parsed_output;
    },
  };
}
