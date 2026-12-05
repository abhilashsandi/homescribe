# HomeScribe

Describe a Home Assistant automation in plain English. HomeScribe drafts it with Claude, checks it against the entities and services your home really has, shows you what it will do and what changes, and saves it only after you approve.

![Next.js 16](https://img.shields.io/badge/Next.js-16-black) ![React 19](https://img.shields.io/badge/React-19-149eca) ![TanStack Query](https://img.shields.io/badge/TanStack-Query-ff4154) ![Radix UI](https://img.shields.io/badge/Radix-UI-161618) ![Claude API](https://img.shields.io/badge/Claude-structured%20outputs-d97757)

## Why

Chatbots write plausible YAML that names `light.hall` when your light is `light.hallway`. Home Assistant saves it, and it never runs. HomeScribe never lets that reach your home:

- Claude answers in a typed schema (structured outputs), not free YAML.
- Every draft is validated against your home: entities, services, service fields, possible states, time formats, which domain a service can act on.
- Errors go back to Claude once with the exact messages, then whatever is left is shown to you and blocks saving.
- You see the automation in plain English, as YAML, and as a diff against the one you're editing.
- Saving goes through a confirmation dialog, and the server re-validates the draft before it writes anything. Unlocking doors or opening the garage needs a second confirmation.

## Try it

```bash
npm install
npm run dev
```

Open http://localhost:3000. With nothing configured you get a demo home and five example requests. The last one asks for a patio heater the demo home doesn't have, so you can see validation stop it.

To use your own home and your own words, copy `.env.example` to `.env.local` and set:

| Variable | What |
| --- | --- |
| `HA_URL` | Your Home Assistant URL, e.g. `http://homeassistant.local:8123` |
| `HA_TOKEN` | A long-lived access token (Profile, Security tab). Saving automations needs an admin user. |
| `ANTHROPIC_API_KEY` | Claude API key. Without it, only the examples draft. |

Run it on your own network. There is no login in front of the app, and anyone who can open it can save automations.

## How it works

```
request ─> home context (entities, areas, services + fields)
        ─> Claude structured output (DraftSchema)
        ─> validate against the home ── errors? ─> one repair round
        ─> plain English / YAML / diff
        ─> approve dialog ─> server re-validates ─> POST /api/config/automation/config/<id>
```

- `lib/ha/live.ts`: Home Assistant WebSocket client (auth, `get_states`, `get_services`, entity/device/area registries) and the REST config API for saving.
- `lib/automation/`: the draft schema and its mapping to HA's config, validation rules, plain-English description, LCS line diff.
- `lib/generate.ts`: the prompt, home context and repair loop. `lib/server/claude.ts` is the Claude adapter.
- `lib/approve.ts`: the only code path that writes to Home Assistant.

Supported today: state, numeric, time and sun triggers; state, numeric, time (with weekdays) and sun conditions; service calls, delays and notifications. See [TASKS.md](TASKS.md) for what's next.

## Development

```bash
npm run typecheck
npm test        # 34 tests, including the live client against local ws and http servers
npm run build
```

Spec-driven: [SPEC.md](SPEC.md), [PLAN.md](PLAN.md), [TASKS.md](TASKS.md), [REVIEW.md](REVIEW.md).

## License

MIT
