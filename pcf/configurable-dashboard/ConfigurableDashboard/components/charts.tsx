/**
 * Chart renderers. Plain SVG so the control ships with no charting dependency (and therefore no
 * external service usage / premium classification).
 *
 * Every renderer receives the same ChartProps, so adding a chart type is a self-contained change.
 */
import * as React from "react";
import { Text } from "@fluentui/react-components";
import { AggregateSpec, ViewDefinition } from "../schema/viewDefinition";
import { GroupedPoint, Row, applyAggregation, formatMetric } from "../data/aggregate";

export interface ChartProps {
  view: ViewDefinition;
  points: GroupedPoint[];
  rows: Row[];
  columnLabels: Record<string, string>;
  palette: string[];
  height: number;
  onSelect: (point: GroupedPoint | undefined) => void;
  selectedKey: string | undefined;
}

const axisStyle: React.CSSProperties = { fontSize: 11, fill: "#605e5c" };

const valueLabel = (point: GroupedPoint, view: ViewDefinition): string =>
  formatMetric(point.value, view.aggregate);

/** Horizontal bars: label on the left, bar growing to the right. Best for long category names. */
const BarChart: React.FC<ChartProps> = ({ view, points, palette, height, onSelect, selectedKey }) => {
  const max = Math.max(...points.map((point) => point.value), 1);
  const rowHeight = Math.max(Math.floor(height / Math.max(points.length, 1)), 22);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {points.map((point, index) => (
        <div
          key={point.key}
          role="button"
          tabIndex={0}
          onClick={() => onSelect(point.key === selectedKey ? undefined : point)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") onSelect(point);
          }}
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(80px, 25%) 1fr auto",
            alignItems: "center",
            gap: 8,
            cursor: "pointer",
            height: rowHeight,
            outline: point.key === selectedKey ? "2px solid #0f6cbd" : "none",
            borderRadius: 4,
            padding: "0 2px",
          }}
        >
          <Text truncate size={200} title={point.label}>
            {point.label}
          </Text>
          <div style={{ background: "#f3f2f1", borderRadius: 4, height: Math.min(rowHeight - 8, 20) }}>
            <div
              style={{
                width: `${(point.value / max) * 100}%`,
                background: palette[index % palette.length],
                height: "100%",
                borderRadius: 4,
                transition: "width 200ms ease",
              }}
            />
          </div>
          {view.showValues !== false && <Text size={200}>{valueLabel(point, view)}</Text>}
        </div>
      ))}
    </div>
  );
};

/** Vertical columns rendered in SVG so the value axis is shared across categories. */
const ColumnChart: React.FC<ChartProps> = ({ view, points, palette, height, onSelect, selectedKey }) => {
  const max = Math.max(...points.map((point) => point.value), 1);
  const width = Math.max(points.length * 64, 240);
  const plotHeight = height - 34;
  const barWidth = Math.max(width / Math.max(points.length, 1) - 16, 8);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img">
      <line x1={0} y1={plotHeight} x2={width} y2={plotHeight} stroke="#e1dfdd" />
      {points.map((point, index) => {
        const barHeight = (point.value / max) * (plotHeight - 18);
        const x = index * (width / Math.max(points.length, 1)) + 8;
        return (
          <g key={point.key} onClick={() => onSelect(point.key === selectedKey ? undefined : point)} style={{ cursor: "pointer" }}>
            <rect
              x={x}
              y={plotHeight - barHeight}
              width={barWidth}
              height={Math.max(barHeight, 1)}
              fill={palette[index % palette.length]}
              opacity={selectedKey === undefined || selectedKey === point.key ? 1 : 0.45}
              rx={3}
            />
            {view.showValues !== false && (
              <text x={x + barWidth / 2} y={plotHeight - barHeight - 4} textAnchor="middle" style={axisStyle}>
                {valueLabel(point, view)}
              </text>
            )}
            <text x={x + barWidth / 2} y={plotHeight + 14} textAnchor="middle" style={axisStyle}>
              {point.label.length > 10 ? `${point.label.slice(0, 9)}…` : point.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/** Trend line. Group by a date-ish column and sort by label for a time series. */
const LineChart: React.FC<ChartProps> = ({ view, points, palette, height, onSelect }) => {
  const max = Math.max(...points.map((point) => point.value), 1);
  const width = Math.max(points.length * 64, 240);
  const plotHeight = height - 34;
  const step = width / Math.max(points.length - 1, 1);
  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? width / 2 : index * step,
    y: plotHeight - (point.value / max) * (plotHeight - 18),
    point,
  }));
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img">
      <line x1={0} y1={plotHeight} x2={width} y2={plotHeight} stroke="#e1dfdd" />
      <polyline
        fill="none"
        stroke={palette[0]}
        strokeWidth={2}
        points={coordinates.map((coordinate) => `${coordinate.x},${coordinate.y}`).join(" ")}
      />
      {coordinates.map((coordinate) => (
        <g key={coordinate.point.key} onClick={() => onSelect(coordinate.point)} style={{ cursor: "pointer" }}>
          <circle cx={coordinate.x} cy={coordinate.y} r={4} fill={palette[0]} />
          {view.showValues !== false && (
            <text x={coordinate.x} y={coordinate.y - 8} textAnchor="middle" style={axisStyle}>
              {valueLabel(coordinate.point, view)}
            </text>
          )}
          <text x={coordinate.x} y={plotHeight + 14} textAnchor="middle" style={axisStyle}>
            {coordinate.point.label.length > 10 ? `${coordinate.point.label.slice(0, 9)}…` : coordinate.point.label}
          </text>
        </g>
      ))}
    </svg>
  );
};

const polarToCartesian = (cx: number, cy: number, radius: number, angle: number): [number, number] => [
  cx + radius * Math.cos(angle),
  cy + radius * Math.sin(angle),
];

/** Share-of-total pie. */
const PieChart: React.FC<ChartProps> = ({ view, points, palette, height, onSelect, selectedKey }) => {
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const size = height;
  const radius = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;
  let angle = -Math.PI / 2;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img">
        {total === 0 ? (
          <circle cx={cx} cy={cy} r={radius} fill="#f3f2f1" />
        ) : (
          points.map((point, index) => {
            const slice = (point.value / total) * Math.PI * 2;
            const [x1, y1] = polarToCartesian(cx, cy, radius, angle);
            const [x2, y2] = polarToCartesian(cx, cy, radius, angle + slice);
            const largeArc = slice > Math.PI ? 1 : 0;
            angle += slice;
            return (
              <path
                key={point.key}
                d={`M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`}
                fill={palette[index % palette.length]}
                opacity={selectedKey === undefined || selectedKey === point.key ? 1 : 0.45}
                onClick={() => onSelect(point.key === selectedKey ? undefined : point)}
                style={{ cursor: "pointer" }}
              />
            );
          })
        )}
      </svg>
      {view.showLegend !== false && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {points.map((point, index) => (
            <div key={point.key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 2,
                  background: palette[index % palette.length],
                  display: "inline-block",
                }}
              />
              <Text size={200}>
                {point.label} — {valueLabel(point, view)}
              </Text>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** Single-number tiles. Uses view.metrics when present, otherwise view.aggregate. */
const KpiChart: React.FC<ChartProps> = ({ view, rows, palette }) => {
  const specs: AggregateSpec[] = view.metrics !== undefined && view.metrics.length > 0 ? view.metrics : [view.aggregate];
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
      {specs.map((spec, index) => (
        <div
          key={`${spec.op}-${spec.field ?? "count"}-${index}`}
          style={{
            minWidth: 140,
            padding: 12,
            borderRadius: 6,
            border: "1px solid #e1dfdd",
            borderTop: `3px solid ${palette[index % palette.length]}`,
            background: "#ffffff",
          }}
        >
          <Text size={200} style={{ color: "#605e5c" }}>
            {spec.label ?? `${spec.op}${spec.field === undefined ? "" : ` of ${spec.field}`}`}
          </Text>
          <div>
            <Text size={700} weight="semibold">
              {formatMetric(applyAggregation(rows, spec), spec)}
            </Text>
          </div>
        </div>
      ))}
    </div>
  );
};

/** Grouped table: one row per group, or the raw rows when no groupBy is set. */
const TableChart: React.FC<ChartProps> = ({ view, points, rows, columnLabels, height }) => {
  const wrapperStyle: React.CSSProperties = { maxHeight: height, overflow: "auto", width: "100%" };
  const thStyle: React.CSSProperties = {
    textAlign: "left",
    borderBottom: "1px solid #e1dfdd",
    padding: "4px 8px",
    fontWeight: 600,
    position: "sticky",
    top: 0,
    background: "#ffffff",
  };
  const tdStyle: React.CSSProperties = { padding: "4px 8px", borderBottom: "1px solid #f3f2f1" };

  if (view.groupBy === undefined) {
    const columns = view.columns ?? Object.keys(columnLabels);
    return (
      <div style={wrapperStyle}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} style={thStyle}>
                  {columnLabels[column] ?? column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td key={column} style={tdStyle}>
                    {row.formatted[column] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div style={wrapperStyle}>
      <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
        <thead>
          <tr>
            <th style={thStyle}>{columnLabels[view.groupBy] ?? view.groupBy}</th>
            <th style={thStyle}>{view.aggregate.label ?? view.aggregate.op}</th>
            <th style={thStyle}>Rows</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.key}>
              <td style={tdStyle}>{point.label}</td>
              <td style={tdStyle}>{valueLabel(point, view)}</td>
              <td style={tdStyle}>{point.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * Chart registry.
 *
 * ADD NEW CHART TYPE HERE (step 2 of 2): implement a React.FC<ChartProps> above and map the chart
 * type literal to it below. No other file needs to change.
 */
export const CHART_REGISTRY: Record<string, React.FC<ChartProps>> = {
  bar: BarChart,
  column: ColumnChart,
  line: LineChart,
  pie: PieChart,
  kpi: KpiChart,
  table: TableChart,
};
