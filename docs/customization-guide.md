# Customization guide

The rule this template follows: **behaviour is data**. Fields, labels, filters, charts and workflow
switches all live in the `cfs_appconfig` (App Configuration) table or in environment variables. Code
changes are only needed to add a *new kind* of thing — a new field type or a new chart type.

Every extension point in the code is marked with an `ADD NEW ... HERE` comment, so
`grep -rn "ADD NEW" --include='*.ts' --include='*.tsx' --include='*.xml' --include='*.yaml' .`
lists them all.

## Add a new field end to end

Example: add a `cfs_owningteam` text column and show it on the form.

1. **Dataverse column.** Add it to `tools/gen_solution_metadata.py` in `RECORD_COLUMNS` at the
   `# ADD NEW RECORD COLUMN HERE` marker, then regenerate and rebuild:

   ```bash
   python3 tools/gen_solution_metadata.py
   npm run build
   ```

   (Or create the column in the maker portal and re-sync the solution source with
   `pac solution sync --solution-folder solution`.)

2. **Configuration row.** Add the field to the `FormSchema.Default` payload — the only required keys
   are `logicalName`, `label` and `type`:

   ```json
   {
     "logicalName": "cfs_owningteam",
     "label": "Owning team",
     "type": "text",
     "order": 90,
     "required": true,
     "filterable": true,
     "sortable": true,
     "helpText": "Team accountable for the record."
   }
   ```

   Supported keys: `required`, `visible`, `readOnly`, `order`, `placeholder`, `helpText`, `min`,
   `max`, `maxLength`, `pattern`, `options`, `optionsKey`, `columnSpan`, `group`, plus `filterable`
   and `sortable` (used by the list screen).

3. **It appears in the form.** No app edit is needed: `App.OnStart` reparses the schema into
   `colFieldConfig`, the named formula `VisibleFieldConfig` orders and filters it, and both the Form
   screen and the Dynamic Form Renderer render whatever is in it. The field is also offered in the
   list screen's filter and sort dropdowns because of `filterable` / `sortable`.

4. **Saving.** When the Dynamic Form Renderer is bound (Studio step), `valuesJson` carries the value
   and Patch happens from the parsed object. The Power Fx fallback form on `FormScreen.fx.yaml`
   writes columns through an explicit `Switch`; add a branch at
   `// ADD NEW COLUMN HERE: add a Patch branch for the new logical name.` — Power Fx cannot patch a
   column whose name is only known at runtime, and the screen shows a visible error naming the field
   if a configured column has no branch.

## Define a new dashboard view

Add a row with `cfs_configtype` = **ViewDefinition** and a JSON `cfs_value`; it appears in the
Dashboard screen's view picker automatically. Schema (parsed by
`pcf/configurable-dashboard/ConfigurableDashboard/schema/viewDefinition.ts`):

```json
{
  "version": 1,
  "name": "Committed amount by priority",
  "chartType": "bar",
  "groupBy": "cfs_priority",
  "aggregate": { "op": "sum", "field": "cfs_amount" },
  "filters": [{ "field": "cfs_status", "operator": "ne", "value": "Complete" }],
  "sort": { "by": "value", "direction": "desc" },
  "topN": 10,
  "palette": ["#0078d4", "#2b88d8"],
  "showValues": true
}
```

- `chartType`: `bar`, `column`, `line`, `pie`, `kpi`, `table`
- `aggregate.op`: `count`, `sum`, `avg`, `min`, `max`, `distinct` (`field` required for all but `count`)
- `filters[].operator`: `eq`, `ne`, `gt`, `ge`, `lt`, `le`, `contains`, `startswith`, `in`, `isblank`, `isnotblank`
- `sort.by`: `label` or `value`

Malformed JSON never white-screens the control: `parseViewDefinition` returns the collected problems,
the dashboard renders them in a message bar, and the same text is emitted on the `configError` output
property so the app can surface it too.

Working examples live in [`sample-config/`](../sample-config/README.md).

## Toggle workflow behaviour

The cloud flow (`flows/RecordCreated.json`) reads its behaviour on every run, so changing data is
enough — no flow edit, no redeploy:

| What | Where | Effect |
| --- | --- | --- |
| Approval on/off | `Workflow.ApprovalEnabled.<profile>` row, falling back to the `cfs_ApprovalEnabled` environment variable | `true` → approval is requested and the record's status is set to Complete/Blocked from the outcome; `false` → a notification mail is sent instead. |
| Notification target | `Workflow.NotificationRecipient.<profile>` row, falling back to `cfs_NotificationRecipient` | Recipient of the mail and assignee of the approval. |
| Notification wording | `Workflow.NotificationBody` row | HTML body of the mail. |
| Which profile is active | `cfs_ConfigProfile` environment variable | Selects the `.<profile>` suffix, so one environment can carry several behaviour sets. |

The row always wins over the environment variable, which lets an admin retarget notifications
without touching the solution.

## Extend the PCF components

### New field type (Dynamic Form Renderer)

1. `pcf/dynamic-form/DynamicFormRenderer/schema/formSchema.ts` — add the literal to `FIELD_TYPES`
   (`ADD NEW FIELD TYPE HERE`, step 1). Parsing, defaults and overrides then accept it.
2. `pcf/dynamic-form/DynamicFormRenderer/components/FieldRenderer.tsx` — add a `case` to the switch
   (`ADD NEW FIELD TYPE HERE`, step 2) returning the Fluent UI control.
3. Optionally add a rule in `schema/validate.ts` if the type needs validation beyond required/
   min/max/pattern.
4. `npm --prefix pcf/dynamic-form run build`.

Field types not handled by the Power Fx fallback form show a visible
`Unsupported field type '<type>'` label on `FormScreen`, so nothing fails silently.

### New chart type (Configurable Dashboard)

1. `schema/viewDefinition.ts` — add the literal to `CHART_TYPES`.
2. `components/charts.tsx` — implement a `React.FC<ChartProps>` and register it in `CHART_REGISTRY`
   (`ADD NEW CHART TYPE HERE`). Grouping/aggregation is already done for you: the component receives
   `GroupedPoint[]`.
3. `npm --prefix pcf/configurable-dashboard run build`.

### New input property (either control)

1. Add a `<property ... usage="input" />` to `ControlManifest.Input.xml`.
2. Add display/description strings to `strings/<Control>.1033.resx` (makers see these in the
   property pane).
3. `npm run refreshTypes` in that project to regenerate `generated/ManifestTypes.d.ts`.
4. Read it in `index.ts` (`updateView`) and pass it into the React props.

## Add a new configuration purpose

`cfs_configtype` is a choice set. Add the option in `tools/gen_solution_metadata.py` at
`# ADD NEW CONFIGURATION TYPE HERE`, regenerate, and read the new rows in `App.OnStart` at
`ADD NEW STARTUP CONFIGURATION HERE`. Screens should only ever read globals set there — never
hardcode a value in a screen.

## Add a new environment variable

Copy a folder under `solution/src/environmentvariabledefinitions/`, change the schema name, and
register a `RootComponent` of type `380` in `solution/src/Other/Solution.xml`
(`ADD NEW SOLUTION COMPONENT HERE`). Supply the value per environment at import time — never in
source.
