# HomeScribe: spec

## Problem

Writing Home Assistant automations means knowing entity ids, service names, field names and the YAML shape. The UI editor helps, but it is many clicks per automation, and LLM chatbots happily invent `light.hall` when your light is `light.hallway`. An automation that names a missing entity saves fine and then silently never runs.

## Goal

Type what you want ("turn on the hallway light when there is motion after sunset, off 2 minutes later"), get a draft that only uses entities and services that exist in your home, see what it will do in plain English and as a diff, and save it to Home Assistant only after you approve.

## Users

Home Assistant owners who are comfortable with the UI but not with YAML, and power users who want a faster first draft.

## Requirements

### Must

1. Read the home over the WebSocket API: states, services with their fields, entity, device and area registries. Skip hidden and disabled entities.
2. Draft with Claude structured outputs into a typed schema (`DraftSchema`), never free YAML.
3. Validate every draft against the real home: entities exist (with "did you mean" suggestions), services exist, the service domain matches each target, data keys are real service fields, states are possible for the domain, times parse, numeric checks target numeric sensors.
4. If validation finds errors, send them back to the model once and re-validate. Show whatever remains; errors block saving.
5. Show the draft three ways: plain English with friendly names, YAML, and a line diff against the automation being edited (or all additions for a new one).
6. List assumptions the model made and parts it could not express.
7. Save only on an explicit approve, through a confirmation dialog. The server re-parses and re-validates the draft from scratch before saving; it trusts nothing the browser sent.
8. Unlocking a lock, opening a cover or disarming an alarm needs a second, explicit confirmation.
9. Work with no Home Assistant and no API key: a demo home and a few example drafts, one of which fails validation on purpose.

### Should

- Edit an existing automation: pick it, describe the change, see a diff.
- Search the entity list while writing the request.

### Won't (for now)

- Scripts, scenes, blueprints, templates, choose/if blocks, device triggers. The schema covers the common 80%: state, numeric, time and sun triggers; state, numeric, time and sun conditions; service calls, delays and notifications.
- Calling services or testing an automation live.
- Multiple users or auth in front of the app. Run it on your own network.

## Data

- `DraftSchema` (Zod): alias, description, mode, triggers, conditions, actions, assumptions, unresolved. Optional fields are nullable and service data is a key/value list so the schema works with structured outputs.
- `toHaConfig` maps a draft to the config HA stores, using the 2024.10+ `triggers` / `conditions` / `actions` keys.

## Interfaces

- `GET /api/home`: home name, mode (live or demo), whether Claude is configured, entities, automations.
- Server actions: `draftAction(request, target)` and `approveAction(draft, target, confirm_sensitive)`.
- Home Assistant: WebSocket `/api/websocket` for reads; REST `POST /api/config/automation/config/<id>` for saves, which is what HA's own editor uses and which reloads automations.

## Success

- No saved automation references an entity or service that does not exist.
- Every save was approved in the dialog, and the saved config matches the diff the user saw.
