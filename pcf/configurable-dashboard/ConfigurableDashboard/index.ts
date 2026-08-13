import * as React from "react";
import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { Dashboard } from "./components/Dashboard";
import { CellValue, GroupedPoint, Row } from "./data/aggregate";
import { ViewDefinition, parseViewDefinition } from "./schema/viewDefinition";

type DataSet = ComponentFramework.PropertyTypes.DataSet;

/**
 * Configurable Dashboard - renders a dataset according to a JSON view definition stored in the
 * Dataverse Configuration table.
 *
 * Data flow:
 *   cfs_appconfig (ViewDefinition row) -> canvas app variable -> viewJson input property
 *   -> parseViewDefinition() -> applyFilters()/groupRows() -> chart registry
 *   -> selectedGroup / aggregatedJson outputs (used by the app for cross-filtering).
 */
export class ConfigurableDashboard implements ComponentFramework.ReactControl<IInputs, IOutputs> {
  private notifyOutputChanged!: () => void;
  private view: ViewDefinition | undefined;
  private configErrors: string[] = [];
  private lastViewJson: string | undefined;
  private selectedGroup = "";
  private aggregated: GroupedPoint[] = [];

  public init(
    _context: ComponentFramework.Context<IInputs>,
    notifyOutputChanged: () => void
  ): void {
    this.notifyOutputChanged = notifyOutputChanged;
  }

  public updateView(context: ComponentFramework.Context<IInputs>): React.ReactElement {
    const viewJson = context.parameters.viewJson.raw ?? "";
    if (viewJson !== this.lastViewJson) {
      this.lastViewJson = viewJson;
      const result = parseViewDefinition(viewJson);
      if (result.ok) {
        this.view = result.value;
        this.configErrors = [];
      } else {
        this.view = undefined;
        this.configErrors = result.errors;
      }
      this.notifyOutputChanged();
    }

    const dataset = context.parameters.records;
    const rows = this.toRows(dataset);
    const columnLabels = this.toColumnLabels(dataset);
    const palette = this.resolvePalette(context.parameters.paletteOverride.raw, this.view);

    return React.createElement(Dashboard, {
      view: this.view,
      configErrors: this.configErrors,
      rows,
      columnLabels,
      title: context.parameters.title.raw ?? "",
      height: context.parameters.chartHeight.raw ?? 260,
      palette,
      showEmptyState: context.parameters.showEmptyState.raw !== false,
      isLoading: dataset.loading,
      onSelect: (point: GroupedPoint | undefined) => {
        this.selectedGroup = point === undefined ? "" : point.key;
        this.notifyOutputChanged();
      },
      onAggregated: (points: GroupedPoint[]) => {
        this.aggregated = points;
        this.notifyOutputChanged();
      },
    });
  }

  /** Flattens the PCF dataset into the plain Row shape the aggregation module works with. */
  private toRows(dataset: DataSet): Row[] {
    if (dataset.loading || dataset.error) return [];
    const columnNames = dataset.columns.map((column) => column.name);
    return dataset.sortedRecordIds.map((recordId) => {
      const record = dataset.records[recordId];
      const values: Record<string, CellValue> = {};
      const formatted: Record<string, string> = {};
      for (const name of columnNames) {
        const raw: unknown = record.getValue(name);
        // Lookups and choices arrive as objects; the formatted value is the display label, so only
        // primitives are kept for maths and filtering.
        values[name] =
          typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean" ? raw : null;
        formatted[name] = record.getFormattedValue(name) ?? "";
      }
      return { id: recordId, values, formatted };
    });
  }

  private toColumnLabels(dataset: DataSet): Record<string, string> {
    const labels: Record<string, string> = {};
    if (dataset.loading || dataset.error) return labels;
    for (const column of dataset.columns) {
      labels[column.name] = column.displayName;
    }
    return labels;
  }

  private resolvePalette(override: string | null, view: ViewDefinition | undefined): string[] {
    if (override !== null && override.trim() !== "") {
      return override
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry) => entry !== "");
    }
    return view?.palette ?? [];
  }

  public getOutputs(): IOutputs {
    return {
      selectedGroup: this.selectedGroup,
      aggregatedJson: JSON.stringify(this.aggregated),
      configError: this.configErrors.join(" "),
    };
  }

  public destroy(): void {
    // No imperative resources to release: the platform unmounts the React tree.
  }
}
