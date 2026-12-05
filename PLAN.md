# HomeScribe: plan

## Architecture

```
Browser (Next.js 16 client components)
  Composer ── useActionState ──> draftAction ──> generator (Claude or examples)
  Review   ── AlertDialog ────> approveAction ──> approveDraft ──> HaClient.saveAutomation
  EntityList ── TanStack Query ──> GET /api/home

Server
  lib/ha/live.ts   WebSocket reads + REST save (real HA)
  lib/ha/mock.ts   in-memory home from fixtures/home.json (demo, tests)
  lib/automation/  draft schema, toHaConfig, validate, describe, yaml + diff
  lib/generate.ts  context, prompt, one repair round
  lib/approve.ts   the only write path
```

## Decisions

- **Typed draft, not YAML.** Structured outputs guarantee the reply parses. Converting to HA's format is our code, so the output shape is always right, and validation works on typed fields.
- **Validation is deterministic and runs twice.** Once after drafting (so the model can fix its own mistakes with exact messages) and again at save time on the server (so a tampered or stale draft cannot be saved).
- **One repair round.** More rounds rarely help and cost latency; the user sees what is left.
- **REST config API for saving.** It is what HA's UI editor uses, writes `automations.yaml`, and reloads. The WebSocket API has no create-automation command.
- **Demo first.** The mock client implements the same interface, so the whole UI and every test run without a home or a key.
- **No `device_id`.** Drafts target entity ids, which survive device re-pairing and are what HA recommends for hand-written automations.

## Risks

- HA's service field list is broad (some services accept fields not in `get_services`). We reject unknown fields; a user can edit in HA afterwards.
- `numeric_state` validity is checked against the current state, which can be `unavailable`. That shows as an error the user can read.
- An access token is an admin credential. The app never sends it to the browser, and the README says to use a dedicated user.

## Testing

- Unit: schema mapping, every validation rule, description, diff, repair loop, Claude adapter with a fake client, approve path including tampering and the sensitive-action confirmation.
- Integration: the live client against a local `ws` server speaking HA's auth and command protocol, and a local HTTP server for the config API.
- Build and a smoke run in CI.
