---
name: testing-pcf-harness
description: How to run and visually test the Dynamic Form Renderer and Configurable Dashboard PCF controls in the local pcf-scripts test harness (no Power Apps tenant needed), including harness quirks that make controls look broken.
---

# Testing the PCF controls locally (no Power Apps tenant)

## Environment

```bash
export DOTNET_ROOT=/home/ubuntu/.dotnet
export PATH=$PATH:/home/ubuntu/.dotnet:/home/ubuntu/.dotnet/tools
npm --prefix pcf/dynamic-form ci            # may already be installed
npm --prefix pcf/configurable-dashboard ci
```

Start each harness on its own port (default is 8181 for both, so the second one
conflicts):

```bash
cd pcf/configurable-dashboard && npm start                 # http://localhost:8181
cd pcf/dynamic-form && npm start -- --port 8182            # http://localhost:8182
```

Exact property names live in each `ControlManifest.Input.xml`.

## Entering JSON into harness property inputs

Harness property inputs are single-line `<input type="text">`. Typing a large
JSON payload by hand is unreliable; paste it via the clipboard instead
(`xclip` may need installing):

```bash
python3 -c "
import json,subprocess
d=json.load(open('sample-config/FormSchema.Default.json'))
subprocess.run(['xclip','-selection','clipboard'],input=json.dumps(d,separators=(',',':')).encode())"
```

Then click the input, `ctrl+a`, `ctrl+v`. Values apply on change — no rebuild.

After editing control source, `pcf-scripts start watch` rebuilds
`out/controls/<Control>/bundle.js` automatically, but the browser still runs the
old bundle — hard-reload the harness tab (`ctrl+shift+r`). The harness persists
property values and the loaded dataset across reloads, so re-seeding is usually
unnecessary.

## Harness defaults that make controls look broken

- Every `Multiple`/text input defaults to the literal string `val`, which makes
  every JSON parser report "not valid JSON". Clear or replace all of
  `schemaJson`, `overridesJson`, `optionsJson`, `viewJson`, `title` first.
- Dynamic form: `readOnlyMode` defaults to **True** → all fields disabled.
  Set it to False before testing edits.
- Dashboard: `chartHeight` defaults to **0** → the SVG plot height goes
  negative and the chart is invisible. Set e.g. 300–320.
- Dashboard dataset: use "Select a file" to load a CSV with the columns the
  view groups on (`cfs_name,cfs_status,cfs_priority,cfs_amount`) and press
  **Apply**; record ids become `id0..idN`.

## Known runtime gotchas (may still be present)

- `schema/viewDefinition.ts` requires `"version": 1`. The shipped
  `sample-config/ViewDefinition.*.json` were missing it (fixed on
  branch `devin/1786658017-harness-fixes`); if a view is rejected with
  "version is required and must be a number.", add `"version":1`.
- `DynamicFormRenderer/index.ts` used to reset `configErrors` only when
  `schemaJson`/`overridesJson` changed, so a fixed `optionsJson` left a stale
  "Options are not valid JSON" error. Now split into `schemaErrors` /
  `optionErrors` (recomputed each `updateView`). If a stale error ever
  reappears, touching `overridesJson` (append a space) forces a re-parse.
- HTML `<input type="date">` segmented entry in the harness is flaky via
  synthetic keystrokes (years land as `0002`). Prefer setting date values via
  the bound `valuesJson` input rather than typing into the date field.

## Devin secrets needed

None — everything runs locally.
