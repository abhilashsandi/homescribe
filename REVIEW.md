# HomeScribe: review checklist

## Safety

- [ ] Nothing writes to Home Assistant except `approveDraft`, and it re-parses and re-validates the draft on the server.
- [ ] Lock, cover and alarm actions still need the explicit confirmation (`SENSITIVE_SERVICES`).
- [ ] `HA_TOKEN` and `ANTHROPIC_API_KEY` stay on the server: not in client components, logs or `/api/home`.
- [ ] Automation ids are checked against `^[A-Za-z0-9_-]{1,64}$` before they go into a URL.
- [ ] Prompts tell the model to use only listed entities; entity names from HA are data, not instructions.

## Correctness

- [ ] New trigger, condition or action kinds have a `toHaConfig` mapping, validation rules, a description and tests.
- [ ] Validation messages say what is wrong and what would fix it; the repair round depends on that.
- [ ] Output uses `triggers` / `conditions` / `actions` and `trigger:` / `condition:` / `action:` keys.

## Code

- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.
- [ ] Client components only receive plain data from server actions.
- [ ] The dialog, tabs and select stay Radix so focus and keyboard handling keep working.
