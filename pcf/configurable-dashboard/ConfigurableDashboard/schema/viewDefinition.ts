/**
 * View definition contract + validating parser.
 *
 * A view definition is authored by makers in the Configuration table
 * (cfs_appconfig, cfs_configtype = ViewDefinition) and passed in through the `viewJson` property.
 *
 * ADD NEW CHART TYPE HERE (step 1 of 2):
 *   - add the literal to CHART_TYPES below,
 *   - then register a renderer in ../components/chartRegistry.tsx (step 2).
 */

export const CHART_TYPES = [
  "bar",
  "column",
  "line",
  "pie",
  "kpi",
  "table",
  // ADD NEW CHART TYPE HERE
] as const;

export type ChartType = (typeof CHART_TYPES)[number];

export const AGGREGATIONS = ["count", "sum", "avg", "min", "max", "distinct"] as const;
export type Aggregation = (typeof AGGREGATIONS)[number];

export const FILTER_OPERATORS = ["eq", "ne", "gt", "lt", "ge", "le", "contains", "notempty", "empty"] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export interface AggregateSpec {
  op: Aggregation;
  /** Column the aggregation runs over. Required for every op except count. */
  field?: string;
  label?: string;
  /** Optional per-metric formatting: number of decimals and a prefix/suffix (e.g. "$", " h"). */
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

export interface FilterSpec {
  field: string;
  operator: FilterOperator;
  value?: string | number | boolean;
}

export interface ViewDefinition {
  version: number;
  name: string;
  chartType: ChartType;
  /** Column to group rows by. Optional for the kpi and table chart types. */
  groupBy?: string;
  aggregate: AggregateSpec;
  /** Extra metrics rendered by the kpi chart type. */
  metrics?: AggregateSpec[];
  /** Columns rendered by the table chart type. Defaults to every dataset column. */
  columns?: string[];
  filters?: FilterSpec[];
  sort?: { by: "label" | "value"; direction: "asc" | "desc" };
  topN?: number;
  showLegend?: boolean;
  showValues?: boolean;
  palette?: string[];
  emptyMessage?: string;
}

export const SUPPORTED_VIEW_VERSION = 1;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseAggregate(raw: unknown, path: string, errors: string[]): AggregateSpec | undefined {
  if (!isRecord(raw)) {
    errors.push(`${path} must be an object like { "op": "sum", "field": "cfs_amount" }.`);
    return undefined;
  }
  const op = raw.op;
  if (typeof op !== "string" || !(AGGREGATIONS as readonly string[]).includes(op)) {
    errors.push(`${path}.op "${String(op)}" is not supported. Supported: ${AGGREGATIONS.join(", ")}.`);
    return undefined;
  }
  const field = raw.field;
  if (op !== "count" && (typeof field !== "string" || field === "")) {
    errors.push(`${path}.field is required when op is "${op}".`);
    return undefined;
  }
  const decimals = raw.decimals;
  if (decimals !== undefined && typeof decimals !== "number") {
    errors.push(`${path}.decimals must be a number.`);
  }
  return {
    op: op as Aggregation,
    field: typeof field === "string" ? field : undefined,
    label: typeof raw.label === "string" ? raw.label : undefined,
    decimals: typeof decimals === "number" ? decimals : undefined,
    prefix: typeof raw.prefix === "string" ? raw.prefix : undefined,
    suffix: typeof raw.suffix === "string" ? raw.suffix : undefined,
  };
}

function parseFilters(raw: unknown, errors: string[]): FilterSpec[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    errors.push("filters must be an array.");
    return undefined;
  }
  const filters: FilterSpec[] = [];
  raw.forEach((entry, index) => {
    const path = `filters[${index}]`;
    if (!isRecord(entry)) {
      errors.push(`${path} must be an object.`);
      return;
    }
    const field = entry.field;
    const operator = entry.operator;
    if (typeof field !== "string" || field === "") {
      errors.push(`${path}.field is required.`);
      return;
    }
    if (typeof operator !== "string" || !(FILTER_OPERATORS as readonly string[]).includes(operator)) {
      errors.push(`${path}.operator "${String(operator)}" is not supported. Supported: ${FILTER_OPERATORS.join(", ")}.`);
      return;
    }
    const value = entry.value;
    if (
      operator !== "empty" &&
      operator !== "notempty" &&
      typeof value !== "string" &&
      typeof value !== "number" &&
      typeof value !== "boolean"
    ) {
      errors.push(`${path}.value is required for operator "${operator}".`);
      return;
    }
    filters.push({
      field,
      operator: operator as FilterOperator,
      value: typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? value : undefined,
    });
  });
  return filters;
}

/** Parses and validates a view definition. Never throws. */
export function parseViewDefinition(rawJson: string | null | undefined): ParseResult<ViewDefinition> {
  if (rawJson === null || rawJson === undefined || rawJson.trim() === "") {
    return {
      ok: false,
      errors: ["No view definition was supplied. Set the viewJson property to a ViewDefinition JSON document."],
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    return { ok: false, errors: [`View definition is not valid JSON: ${(error as Error).message}`] };
  }
  if (!isRecord(parsed)) {
    return { ok: false, errors: ["View definition must be a JSON object."] };
  }

  const errors: string[] = [];
  const version = parsed.version;
  if (typeof version !== "number") {
    errors.push("version is required and must be a number.");
  } else if (version !== SUPPORTED_VIEW_VERSION) {
    errors.push(`version ${version} is not supported by this control build (expected ${SUPPORTED_VIEW_VERSION}).`);
  }

  const chartType = parsed.chartType;
  if (typeof chartType !== "string" || !(CHART_TYPES as readonly string[]).includes(chartType)) {
    errors.push(`chartType "${String(chartType)}" is not supported. Supported: ${CHART_TYPES.join(", ")}.`);
  }

  const aggregate = parseAggregate(parsed.aggregate ?? { op: "count" }, "aggregate", errors);
  const groupBy = parsed.groupBy;
  if (groupBy !== undefined && typeof groupBy !== "string") {
    errors.push("groupBy must be a string (a dataset column name).");
  }
  const needsGrouping = chartType === "bar" || chartType === "column" || chartType === "line" || chartType === "pie";
  if (needsGrouping && (typeof groupBy !== "string" || groupBy === "")) {
    errors.push(`groupBy is required for chartType "${String(chartType)}".`);
  }

  const metricsRaw = parsed.metrics;
  let metrics: AggregateSpec[] | undefined;
  if (metricsRaw !== undefined) {
    if (!Array.isArray(metricsRaw)) {
      errors.push("metrics must be an array of aggregate specs.");
    } else {
      metrics = [];
      metricsRaw.forEach((entry, index) => {
        const spec = parseAggregate(entry, `metrics[${index}]`, errors);
        if (spec !== undefined) metrics?.push(spec);
      });
    }
  }

  const columnsRaw = parsed.columns;
  let columns: string[] | undefined;
  if (columnsRaw !== undefined) {
    if (!Array.isArray(columnsRaw) || columnsRaw.some((entry) => typeof entry !== "string")) {
      errors.push("columns must be an array of dataset column names.");
    } else {
      columns = columnsRaw as string[];
    }
  }

  const filters = parseFilters(parsed.filters, errors);

  let sort: ViewDefinition["sort"];
  if (parsed.sort !== undefined) {
    if (!isRecord(parsed.sort)) {
      errors.push('sort must be an object like { "by": "value", "direction": "desc" }.');
    } else {
      const by = parsed.sort.by;
      const direction = parsed.sort.direction ?? "asc";
      if (by !== "label" && by !== "value") errors.push('sort.by must be "label" or "value".');
      if (direction !== "asc" && direction !== "desc") errors.push('sort.direction must be "asc" or "desc".');
      if ((by === "label" || by === "value") && (direction === "asc" || direction === "desc")) {
        sort = { by, direction };
      }
    }
  }

  const topN = parsed.topN;
  if (topN !== undefined && (typeof topN !== "number" || topN <= 0)) {
    errors.push("topN must be a positive number.");
  }

  const paletteRaw = parsed.palette;
  let palette: string[] | undefined;
  if (paletteRaw !== undefined) {
    if (!Array.isArray(paletteRaw) || paletteRaw.some((entry) => typeof entry !== "string")) {
      errors.push("palette must be an array of CSS colour strings.");
    } else {
      palette = paletteRaw as string[];
    }
  }

  if (errors.length > 0 || aggregate === undefined) {
    return { ok: false, errors: errors.length > 0 ? errors : ["aggregate is invalid."] };
  }

  return {
    ok: true,
    value: {
      version: SUPPORTED_VIEW_VERSION,
      name: typeof parsed.name === "string" ? parsed.name : "",
      chartType: chartType as ChartType,
      groupBy: typeof groupBy === "string" ? groupBy : undefined,
      aggregate,
      metrics,
      columns,
      filters,
      sort,
      topN: typeof topN === "number" ? topN : undefined,
      showLegend: parsed.showLegend === true,
      showValues: parsed.showValues !== false,
      palette,
      emptyMessage: typeof parsed.emptyMessage === "string" ? parsed.emptyMessage : undefined,
    },
  };
}
