import type { Draft } from './automation/draft';
import type { Generator } from './generate';

/** Pre-written drafts so the demo works without an API key. Requests must match exactly. */
export const EXAMPLES: { request: string; draft: Draft }[] = [
  {
    request: 'Turn on the hallway light when there is motion after sunset, and turn it off 2 minutes after the motion stops',
    draft: {
      alias: 'Hallway motion light',
      description: 'Hallway light on with motion after dark, off 2 minutes after motion clears.',
      mode: 'restart',
      triggers: [{ kind: 'state', entity_ids: ['binary_sensor.hallway_motion'], to: 'on', from: null, for_seconds: null }],
      conditions: [{ kind: 'sun', after: 'sunset', before: 'sunrise' }],
      actions: [
        { kind: 'service', service: 'light.turn_on', entity_ids: ['light.hallway'], data: [{ key: 'brightness_pct', value: '60' }] },
        { kind: 'delay', seconds: 120 },
        { kind: 'service', service: 'light.turn_off', entity_ids: ['light.hallway'], data: [] },
      ],
      assumptions: ['"After sunset" means between sunset and sunrise.', 'Brightness 60% since none was given.'],
      unresolved: [],
    },
  },
  {
    request: 'Start the coffee maker at 6:45 on weekdays',
    draft: {
      alias: 'Weekday coffee',
      description: 'Coffee maker on at 06:45, Monday to Friday.',
      mode: 'single',
      triggers: [{ kind: 'time', at: '06:45' }],
      conditions: [{ kind: 'time', after: null, before: null, weekdays: ['mon', 'tue', 'wed', 'thu', 'fri'] }],
      actions: [{ kind: 'service', service: 'switch.turn_on', entity_ids: ['switch.coffee_maker'], data: [] }],
      assumptions: [],
      unresolved: [],
    },
  },
  {
    request: 'Tell Alex if the front door is left open for 5 minutes while vacation mode is on',
    draft: {
      alias: 'Front door left open on vacation',
      description: 'Notify Alex when the front door stays open 5 minutes and vacation mode is on.',
      mode: 'single',
      triggers: [{ kind: 'state', entity_ids: ['binary_sensor.front_door'], to: 'on', from: null, for_seconds: 300 }],
      conditions: [{ kind: 'state', entity_id: 'input_boolean.vacation_mode', state: 'on' }],
      actions: [{ kind: 'notify', service: 'notify.mobile_app_alex_phone', message: 'The front door has been open for 5 minutes.', title: 'Front door' }],
      assumptions: ['Alex is reached through the Alex phone app notifier.'],
      unresolved: [],
    },
  },
  {
    request: 'Change the porch light to come on 15 minutes before sunset at 40% brightness',
    draft: {
      alias: 'Porch light at sunset',
      description: '',
      mode: 'single',
      triggers: [{ kind: 'sun', event: 'sunset', offset_minutes: -15 }],
      conditions: [],
      actions: [{ kind: 'service', service: 'light.turn_on', entity_ids: ['light.porch'], data: [{ key: 'brightness_pct', value: '40' }] }],
      assumptions: [],
      unresolved: [],
    },
  },
  {
    request: 'Turn on the patio heater when it gets below 5 degrees outside',
    draft: {
      alias: 'Patio heater when cold',
      description: 'Patio heater on below 5°C outside.',
      mode: 'single',
      triggers: [{ kind: 'numeric_state', entity_id: 'sensor.outdoor_temperature', above: null, below: 5, for_seconds: null }],
      conditions: [],
      actions: [{ kind: 'service', service: 'switch.turn_on', entity_ids: ['switch.patio_heater'], data: [] }],
      assumptions: [],
      unresolved: [],
    },
  },
];

/** Offline generator for the demo. The last example deliberately names an entity this home lacks. */
export const exampleGenerator: Generator = {
  name: 'examples (offline)',
  async draft({ request }) {
    const hit = EXAMPLES.find((e) => e.request.trim().toLowerCase() === request.trim().toLowerCase());
    if (!hit) throw new Error('Without ANTHROPIC_API_KEY the demo only drafts the example requests. Pick one from the list, or set a key.');
    return structuredClone(hit.draft);
  },
};
