# Setup guide

Everything in this repository builds offline. Only the steps marked **TENANT** need a Power Apps
environment; they are listed together in [Tenant-only steps](#tenant-only-steps) so you can see the
full remaining work before you start.

## 1. Prerequisites

| Tool | Version used here | Notes |
| --- | --- | --- |
| Node.js | 22.x | Ships npm 10; PCF controls need Node 18 or newer. |
| .NET SDK | 8.0.x | Required by `pac` and by Solution Packager via MSBuild. |
| Power Apps CLI (`pac`) | 1.43.6 | `dotnet tool install --global Microsoft.PowerApps.CLI.Tool --version 1.43.6` |
| Power Apps environment | — | Must have Dataverse provisioned, plus a maker/system-customizer role. |

Add the .NET tools directory to `PATH` (Linux/macOS shown; on Windows the installer does this):

```bash
export DOTNET_ROOT="$HOME/.dotnet"
export PATH="$PATH:$HOME/.dotnet:$HOME/.dotnet/tools"
pac help          # confirms the CLI resolves
```

> The pinned CLI version matters: `Microsoft.PowerApps.CLI.Tool` releases occasionally ship a
> package whose `DotnetToolSettings.xml` is missing, and `dotnet tool install` then fails. 1.43.6 is
> known good and is what CI installs.

## 2. Install dependencies

```bash
npm run install:all      # npm ci in pcf/dynamic-form and pcf/configurable-dashboard
```

## 3. Build the PCF controls

```bash
npm run lint             # eslint (TypeScript strict) for both controls
npm run build:pcf        # pcf-scripts build -> pcf/*/out/controls/<Control>/bundle.js
```

Both controls are built in **strict** TypeScript (`tsconfig.json` in each project enables `strict`,
`noImplicitAny`, `strictNullChecks`, `noUnusedLocals`, `noImplicitReturns`,
`noFallthroughCasesInSwitch`).

## 4. Build the importable solution

```bash
npm run build            # canvas:pack + flow:stage + solution:pack
```

This produces `out/ConfigurableStarterTemplate.zip`. The three sub-steps are:

1. `canvas:pack` — `pac canvas pack` turns `canvas-app/` (YAML source) into
   `solution/src/CanvasApps/cfs_configurablestarterapp_e4f1a_DocumentUri.msapp`.
2. `flow:stage` — copies `flows/RecordCreated.json` into `solution/src/Workflows/` under the file
   name that `solution/src/Other/Customizations.xml` references.
3. `solution:pack` — `dotnet build solution/solution.cdsproj`. The two `ProjectReference` entries in
   the `.cdsproj` build the PCF controls first and inject their manifests and bundles, then Solution
   Packager writes the zip.

Both generated files are git-ignored: the canvas app and the flow are source-controlled in
`canvas-app/` and `flows/`, never as binaries.

## 5. Authenticate (**TENANT**)

```bash
pac auth create --name starter --environment https://<your-org>.crm.dynamics.com
pac auth list
```

`pac auth create` opens a browser for interactive sign-in. For CI use a service principal:
`pac auth create --applicationId <app-id> --clientSecret <secret> --tenant <tenant-id> --environment <url>`.

## 6. Import the solution (**TENANT**)

Environment-specific values are environment variables, never source constants, so supply them at
import time:

```bash
pac solution import \
  --path out/ConfigurableStarterTemplate.zip \
  --activate-plugins \
  --publish-changes
```

Then set the four environment variable **values** (Solutions → Configurable Starter Template →
Environment variables, or `pac env`):

| Variable | Meaning |
| --- | --- |
| `cfs_NotificationRecipient` | Mailbox that receives new-record notifications / approvals. |
| `cfs_ApprovalEnabled` | `yes` to require approval on record creation. |
| `cfs_ConfigProfile` | Which configuration profile this environment uses (`Default`). |
| `cfs_TeamsWebhookUrl` | Optional incoming-webhook URL if you extend the flow to post to Teams. |

To script this, export a deployment settings file
(`pac solution create-settings --solution-zip out/ConfigurableStarterTemplate.zip --settings-file settings.json`),
fill in the values per environment, and import with `--settings-file settings.json`.

## 7. Seed configuration data (**TENANT**)

Create one App Configuration row per file in [`sample-config/`](../sample-config/README.md). The app
reads only rows where `cfs_isactive = true`, ordered by `cfs_sequence`. Nothing works until at least
the `FormSchema.Default` row exists — the form and list screens are entirely driven by it.

## 8. Bind the canvas app to data (**TENANT**)

`pac canvas pack` cannot create Dataverse data-source bindings offline: a bound canvas app source
tree embeds the environment's instance URL and table metadata, which would hardcode
environment-specific values. The app therefore ships with screens, formulas and controls, and is
bound once per environment in Studio:

1. Open **Configurable Starter App** in Power Apps Studio (Edit).
2. Add data → Dataverse → the `Record`, `App Configuration` and `Reference Data` tables. Keep the
   default display names `Records`, `App Configurations`, `Reference Data`; the formulas use those.
3. Insert → Code components → **Dynamic Form Renderer** on the Form screen and **Configurable
   Dashboard** on the Dashboard screen (see the property bindings listed in
   [architecture.md](architecture.md#pcf-property-bindings)).
4. Save and publish. Then bring the bindings back into source control:

```bash
# download the published .msapp from Studio, place it at the path below, then:
npm run canvas:unpack     # rewrites canvas-app/ YAML from the .msapp
git diff canvas-app       # review and commit the data-source bindings
```

## 9. Turn on the flow (**TENANT**)

The imported cloud flow **Record Created - Configurable Notification** needs connections for
Dataverse, Office 365 Outlook and Approvals. Open it once, confirm the three connection references,
and turn it on. Its behaviour then comes from data only — see
[customization-guide.md](customization-guide.md#toggle-workflow-behaviour).

## Tenant-only steps

| Step | Why a tenant is required |
| --- | --- |
| `pac auth create` | Interactive or service-principal sign-in against a real environment. |
| `pac solution import` | Writes the solution into Dataverse. |
| Environment variable values | Values are per environment by design and are deliberately absent from source. |
| App Configuration rows | Application data, not solution metadata. |
| Canvas data-source binding + code component insertion | Binding embeds the environment's instance URL and table metadata; must be done in Studio, then round-tripped with `npm run canvas:unpack`. |
| Flow connections + activation | Connection references resolve to per-user/per-environment connections. |
| End-to-end run (create record → chart → notification/approval) | Requires the imported app, Dataverse rows and live connectors. |

Everything else — solution source, PCF builds, canvas source pack, flow definition, and the
importable zip — is produced and verified by `npm run build` with no tenant.
