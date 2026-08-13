/**
 * Grouping / filtering / aggregation. Deliberately free of any PCF dependency so it can be reasoned
 * about (and unit tested) as a pure function over rows.
 *
 * ADD NEW AGGREGATION HERE: extend AGGREGATIONS in ../schema/viewDefinition.ts and add a branch to
 * applyAggregation below.
 */
import { AggregateSpec, FilterSpec, ViewDefinition } from "../schema/viewDefinition";

export type CellValue = string | number | boolean | null;

export interface Row {
  id: string;
  /** Raw values keyed by dataset column name; used for maths and filtering. */
  values: Record<string, CellValue>;
  /** Platform-formatted values keyed by column name; used for labels. */
  formatted: Record<string, string>;
}

export interface GroupedPoint {
  key: string;
  label: string;
  value: number;
  count: number;
  recordIds: string[];
}

const toNumber = (value: CellValue): number | undefined => {
  if (typeof value === "number") return Number.isNaN(value) ? undefined : value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
};

const isEmpty = (value: CellValue): boolean => value === null || value === undefined || value === "";

export function matchesFilter(row: Row, filter: FilterSpec): boolean {
  const raw = row.values[filter.field] ?? null;
  switch (filter.operator) {
    case "empty":
      return isEmpty(raw);
    case "notempty":
      return !isEmpty(raw);
    case "eq":
      return String(raw) === String(filter.value);
    case "ne":
      return String(raw) !== String(filter.value);
    case "contains":
      return String(row.formatted[filter.field] ?? raw ?? "")
        .toLowerCase()
        .includes(String(filter.value ?? "").toLowerCase());
    case "gt":
    case "lt":
    case "ge":
    case "le": {
      const left = toNumber(raw);
      const right = toNumber(filter.value ?? null);
      if (left === undefined || right === undefined) return false;
      if (filter.operator === "gt") return left > right;
      if (filter.operator === "lt") return left < right;
      if (filter.operator === "ge") return left >= right;
      return left <= right;
    }
    default:
      return true;
  }
}

export function applyFilters(rows: Row[], filters: FilterSpec[] | undefined): Row[] {
  if (filters === undefined || filters.length === 0) return rows;
  return rows.filter((row) => filters.every((filter) => matchesFilter(row, filter)));
}

export function applyAggregation(rows: Row[], spec: AggregateSpec): number {
  if (spec.op === "count") return rows.length;
  const field = spec.field;
  if (field === undefined) return 0;
  if (spec.op === "distinct") {
    return new Set(rows.map((row) => String(row.values[field] ?? ""))).size;
  }
  const numbers = rows
    .map((row) => toNumber(row.values[field] ?? null))
    .filter((value): value is number => value !== undefined);
  if (numbers.length === 0) return 0;
  switch (spec.op) {
    case "sum":
      return numbers.reduce((total, value) => total + value, 0);
    case "avg":
      return numbers.reduce((total, value) => total + value, 0) / numbers.length;
    case "min":
      return Math.min(...numbers);
    case "max":
      return Math.max(...numbers);
    default:
      return 0;
  }
}

const EMPTY_GROUP_LABEL = "(blank)";

export function groupRows(rows: Row[], view: ViewDefinition): GroupedPoint[] {
  const groupBy = view.groupBy;
  if (groupBy === undefined) {
    return [
      {
        key: "all",
        label: view.aggregate.label ?? "All",
        value: applyAggregation(rows, view.aggregate),
        count: rows.length,
        recordIds: rows.map((row) => row.id),
      },
    ];
  }
  const buckets = new Map<string, { label: string; rows: Row[] }>();
  for (const row of rows) {
    const raw = row.values[groupBy] ?? null;
    const key = isEmpty(raw) ? "" : String(raw);
    const label = isEmpty(raw) ? EMPTY_GROUP_LABEL : (row.formatted[groupBy] ?? String(raw));
    const bucket = buckets.get(key);
    if (bucket === undefined) {
      buckets.set(key, { label, rows: [row] });
    } else {
      bucket.rows.push(row);
    }
  }
  let points: GroupedPoint[] = [...buckets.entries()].map(([key, bucket]) => ({
    key,
    label: bucket.label,
    value: applyAggregation(bucket.rows, view.aggregate),
    count: bucket.rows.length,
    recordIds: bucket.rows.map((row) => row.id),
  }));

  const sort = view.sort ?? { by: "label" as const, direction: "asc" as const };
  const factor = sort.direction === "desc" ? -1 : 1;
  points = points.sort((a, b) =>
    sort.by === "value" ? factor * (a.value - b.value) : factor * a.label.localeCompare(b.label)
  );
  if (view.topN !== undefined) points = points.slice(0, view.topN);
  return points;
}

export function formatMetric(value: number, spec: AggregateSpec): string {
  const decimals = spec.decimals ?? (Number.isInteger(value) ? 0 : 2);
  const formatted = value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${spec.prefix ?? ""}${formatted}${spec.suffix ?? ""}`;
}

export const DEFAULT_PALETTE = [
  "#0f6cbd",
  "#107c10",
  "#c50f1f",
  "#8764b8",
  "#ca5010",
  "#038387",
  "#5c2e91",
  "#986f0b",
];
