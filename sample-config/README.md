# Sample configuration rows

Each file here is the `cfs_value` payload of one row in the **App Configuration** (`cfs_appconfig`)
table. Nothing in this folder is imported automatically — create the rows after importing the
solution (see [../docs/setup-guide.md](../docs/setup-guide.md)).

| File | `cfs_name` | `cfs_configtype` | Consumed by |
| --- | --- | --- | --- |
| `FormSchema.Default.json` | `FormSchema.Default` | FormSchema | `App.OnStart` → Form screen → Dynamic Form Renderer `schemaJson` |
| `ViewDefinition.OpenByStatus.json` | `ViewDefinition.OpenByStatus` | ViewDefinition | Dashboard screen → Configurable Dashboard `viewJson` |
| `ViewDefinition.AmountByPriority.json` | `ViewDefinition.AmountByPriority` | ViewDefinition | Dashboard screen → Configurable Dashboard `viewJson` |
| `OptionCatalog.Default.json` | `OptionCatalog.Default` | OptionCatalog | Dynamic Form Renderer `optionsJson` (resolves `optionsKey`) |

Workflow behaviour uses scalar rows rather than JSON:

| `cfs_name` | `cfs_configtype` | `cfs_value` |
| --- | --- | --- |
| `Workflow.ApprovalEnabled.Default` | WorkflowToggle | `true` / `false` |
| `Workflow.NotificationRecipient.Default` | WorkflowToggle | mailbox address (overrides the `cfs_NotificationRecipient` environment variable) |
| `Workflow.NotificationBody` | WorkflowToggle | HTML body used in the notification mail |

Label overrides are also scalar rows, e.g. `cfs_name` = `Label.ListTitle`,
`cfs_configtype` = LabelOverride, `cfs_value` = `Purchase requests`.

The suffix after the purpose (`.Default`) is the **configuration profile**, read from the
`cfs_ConfigProfile` environment variable, so one environment can host several configuration sets.
