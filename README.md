# Configurable Power Apps starter template

A Power Apps starter application whose fields, views and workflow behaviour are **configuration
data**, not code. A business user adds a Dataverse column and an App Configuration row, and the field
appears in the form, in the list screen's filter/sort pickers and in the dashboard — no app edit, no
flow edit, no redeploy.

```
solution/        Dataverse solution source (tables, choices, relationships, environment variables)
canvas-app/      unpacked canvas app source (App.fx.yaml + 3 screens)
pcf/dynamic-form/            "Dynamic Form Renderer" PCF control (TypeScript strict + React + Fluent UI)
pcf/configurable-dashboard/  "Configurable Chart/Dashboard" PCF control
flows/           cloud flow definition, driven by Configuration rows and environment variables
sample-config/   example App Configuration payloads (form schema, view definitions, option catalog)
docs/            setup, customization and architecture guides
tools/           solution metadata generator and the build orchestrator
```

## Build

```bash
npm run install:all     # dependencies for both PCF projects
npm run lint            # eslint over both controls
npm run build:pcf       # pcf-scripts build
npm run build           # canvas pack + flow stage + solution pack
                        # -> out/ConfigurableStarterTemplate.zip
```

Requires Node 18+, .NET 8 SDK and `pac` 1.43.6 (`dotnet tool install --global Microsoft.PowerApps.CLI.Tool --version 1.43.6`).
CI runs exactly these commands and uploads the solution zip.

## Documentation

- [docs/setup-guide.md](docs/setup-guide.md) — prerequisites, build, authentication, import, and the
  explicit list of steps that require a tenant.
- [docs/customization-guide.md](docs/customization-guide.md) — add a field end to end, define a
  dashboard view, toggle workflow behaviour, extend the PCF controls.
- [docs/architecture.md](docs/architecture.md) — how configuration flows into the app, both controls
  and the flow.

## Extensibility markers

Every place a developer might need to touch is commented:

```bash
grep -rn "ADD NEW" --include='*.ts' --include='*.tsx' --include='*.xml' \
                   --include='*.yaml' --include='*.py' --include='*.js' .
```
