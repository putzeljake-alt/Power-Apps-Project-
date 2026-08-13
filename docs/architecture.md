# Architecture overview

## Principle

One table — `cfs_appconfig` (App Configuration) — plus four environment variables describe the whole
application surface. The canvas app reads that configuration once at startup, projects it into
globals and named formulas, and passes JSON straight through to two PCF controls that render it. The
cloud flow reads the same table at runtime. Nothing downstream contains a field list, a label, a
chart definition or a notification target.

## Configuration data flow

```
                        Dataverse
  ┌──────────────────────────────────────────────────────────────┐
  │  cfs_appconfig (App Configuration)      cfs_record (Record)  │
  │  ─ FormSchema.<profile>      JSON       ─ cfs_name           │
  │  ─ ViewDefinition.<name>     JSON       ─ cfs_status  choice │
  │  ─ OptionCatalog.<profile>   JSON       ─ cfs_priority choice│
  │  ─ WorkflowToggle rows       scalar     ─ cfs_amount ...     │
  │  ─ LabelOverride rows        scalar     ─ cfs_referencedataid│
  │                                            └─► cfs_referencedata (lookup, admin-extensible)
  │  Environment variables: cfs_ConfigProfile, cfs_ApprovalEnabled,
  │                        cfs_NotificationRecipient, cfs_TeamsWebhookUrl
  └───────┬───────────────────────────────────────────┬──────────┘
          │ read once at startup                      │ read on every run
          ▼                                           ▼
  ┌───────────────────────────────┐          ┌─────────────────────────────┐
  │ Canvas app  App.OnStart       │          │ Cloud flow                  │
  │  gblConfigProfile             │          │  trigger: cfs_record create │
  │  colAppConfig  (active rows)  │          │  list WorkflowToggle rows   │
  │  gblFormSchemaJson ─┐         │          │  configMap  ─► approval?    │
  │  colFieldConfig     │         │          │    yes ─► Approvals ─► set  │
  │  colViewConfig      │         │          │           status from       │
  │  gblOptionCatalogJson         │          │           outcome           │
  │  gblApprovalEnabled           │          │    no  ─► mail to resolved  │
  │ Named formulas:               │          │           recipient        │
  │  VisibleFieldConfig           │          └─────────────────────────────┘
  │  FilterableFields             │
  │  SortableFields               │
  │  ConfigLabel(key, fallback)   │
  └───┬────────────┬──────────────┘
      │            │
      ▼            ▼
  ListScreen   FormScreen ──────► Dynamic Form Renderer (PCF)
   gallery      field gallery      schemaJson / overridesJson / optionsJson / valuesJson (bound)
   filter +     (Power Fx          → parse ► validate ► Fluent UI fields
   sort from     fallback)         → valuesJson, isValid, validationErrorsJson, configError
   config
      │
      ▼
  DashboardScreen ─────────────► Configurable Dashboard (PCF)
   view picker over               records (dataset) + viewJson
   colViewConfig                  → filter ► aggregate ► group ► sort ► topN
                                  → CHART_REGISTRY[chartType]
                                  → selectedGroup, aggregatedJson, configError
```

## Canvas app startup

`canvas-app/Src/App.fx.yaml`:

1. Resolve the profile: `Param("configProfile")` → `cfs_ConfigProfile` environment variable →
   `"Default"`.
2. `ClearCollect(colAppConfig, ...)` — all rows where `cfs_isactive`, ordered by `cfs_sequence`.
3. `gblFormSchemaJson` — the `FormSchema.<profile>` row, handed unchanged to the form control;
   `colFieldConfig` is the parsed projection (`LogicalName`, `Label`, `FieldType`, `Visible`,
   `Filterable`, `Sortable`, `Order`) that Power Fx formulas bind to.
4. `colViewConfig` — every ViewDefinition row; the dashboard's picker is just this collection.
5. `gblOptionCatalogJson` — choice catalogue resolved by `optionsKey`.
6. `gblApprovalEnabled` — mirrors what the flow will do, for UI messaging only.

Named formulas (`VisibleFieldConfig`, `FilterableFields`, `SortableFields`, `ConfigLabel`)
re-evaluate automatically, so a screen can never hold a stale copy of the configuration.

## Screens

| Screen | Configuration it consumes |
| --- | --- |
| `ListScreen` | `FilterableFields` / `SortableFields` populate the filter and sort dropdowns; `ConfigLabel` supplies every caption. Delegable text filters are mapped in a `Switch` marked `ADD NEW FILTERABLE COLUMN HERE`. |
| `FormScreen` | `VisibleFieldConfig` drives a field gallery with per-type editors; unsupported types render a visible error rather than nothing. This is the no-PCF fallback and is replaced by the Dynamic Form Renderer once bound in Studio. |
| `DashboardScreen` | The selected ViewDefinition row: `chartType`, `groupBy`, `aggregate.op`/`aggregate.field`. KPI, chart and table presentations are all driven by that JSON; a missing or malformed row renders a visible message. |

## Dynamic Form Renderer (PCF)

`pcf/dynamic-form/DynamicFormRenderer/`

| Layer | File | Responsibility |
| --- | --- | --- |
| Parse | `schema/formSchema.ts` | `parseFormSchema`, `parseOverrides`, `parseOptionCatalog`, `parseValues`, `applyOverrides`, `resolveOptions`. Typed `FormFieldSchema`; unknown types are reported, not guessed. `FIELD_TYPES` is the single list of supported types. |
| Validate | `schema/validate.ts` | `validateField` / `validateForm`: required, min/max, maxLength, pattern, email/url shape. |
| Render | `components/DynamicForm.tsx`, `components/FieldRenderer.tsx` | Grouping, column spans, touched state, validation summary; one `case` per field type. |
| Fail | `components/ConfigErrorState.tsx` | Malformed schema/overrides/options render a Fluent UI `MessageBar` listing every problem. |
| Bridge | `index.ts` | Reads manifest inputs, renders React, emits outputs. |

Outputs: `valuesJson` (bound), `isValid`, `validationErrorsJson`, `configError`.

## Configurable Dashboard (PCF)

`pcf/configurable-dashboard/ConfigurableDashboard/`

| Layer | File | Responsibility |
| --- | --- | --- |
| Parse | `schema/viewDefinition.ts` | `parseViewDefinition`; `CHART_TYPES` and `AGGREGATIONS` are the supported sets. |
| Shape | `data/aggregate.ts` | `applyFilters` → `applyAggregation` → `groupRows` (+ sort, topN). |
| Render | `components/charts.tsx`, `components/Dashboard.tsx` | `CHART_REGISTRY` maps `chartType` to a renderer; the shell handles loading, empty and error states and click selection. |
| Bridge | `index.ts` | Dataset → primitive `Row` values plus `getFormattedValue()` display text for lookups/choices. |

Outputs: `selectedGroup`, `aggregatedJson`, `configError`.

### PCF property bindings

Set these when inserting the controls in Studio (see setup guide step 8):

| Control | Property | Binding |
| --- | --- | --- |
| Dynamic Form Renderer | `schemaJson` | `gblFormSchemaJson` |
| | `optionsJson` | `gblOptionCatalogJson` |
| | `overridesJson` | `Coalesce(LookUp(colAppConfig, cfs_name = "FormOverrides." & gblConfigProfile).cfs_value, "{}")` |
| | `valuesJson` | `gblFormValuesJson` (bound, two-way) |
| | `columnsPerRow` | `2` |
| | `readOnlyMode` / `showValidationSummary` | `false` / `true` |
| Configurable Dashboard | `records` | `Records` |
| | `viewJson` | `Coalesce(gblSelectedView.cfs_value, "{}")` |
| | `title` | `ConfigLabel("Label.Summary", "Summary")` |
| | `chartHeight` | `260` |

## Solution packaging

```
canvas-app/  ──pac canvas pack──►  solution/src/CanvasApps/*.msapp   (git-ignored)
flows/       ──copy───────────────►  solution/src/Workflows/*.json     (git-ignored)
pcf/*        ──ProjectReference───►  solution/obj/.../Controls/*        (bundle + manifest)
solution/src ──Solution Packager──►  out/ConfigurableStarterTemplate.zip
```

`solution/src/Other/Solution.xml` lists the root components (entities, option sets, both PCF
controls, the canvas app, the flow, the four environment variable definitions);
`solution/src/Other/Customizations.xml` carries the cloud-flow registration;
`solution/src/Other/Relationships.xml` carries the `cfs_referencedata` → `cfs_record` lookup.

Environment variable *definitions* are in the solution; *values* are supplied per environment at
import, which is what keeps environment-specific data out of source.
