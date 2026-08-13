/**
 * Dashboard shell: title, config error state, empty state, and dispatch into the chart registry.
 */
import * as React from "react";
import { MessageBar, MessageBarBody, MessageBarTitle, Text } from "@fluentui/react-components";
import { CHART_REGISTRY, ChartProps } from "./charts";
import { GroupedPoint, Row, DEFAULT_PALETTE, applyFilters, groupRows } from "../data/aggregate";
import { ViewDefinition } from "../schema/viewDefinition";

export interface DashboardProps {
  view: ViewDefinition | undefined;
  configErrors: string[];
  rows: Row[];
  columnLabels: Record<string, string>;
  title: string;
  height: number;
  palette: string[];
  showEmptyState: boolean;
  isLoading: boolean;
  onSelect: (point: GroupedPoint | undefined) => void;
  onAggregated: (points: GroupedPoint[]) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  view,
  configErrors,
  rows,
  columnLabels,
  title,
  height,
  palette,
  showEmptyState,
  isLoading,
  onSelect,
  onAggregated,
}) => {
  const [selectedKey, setSelectedKey] = React.useState<string | undefined>(undefined);

  const filteredRows = view === undefined ? [] : applyFilters(rows, view.filters);
  const points = view === undefined ? [] : groupRows(filteredRows, view);
  // Serialised points act as the effect key so the aggregated output only fires on real changes.
  const pointsKey = JSON.stringify(points);

  React.useEffect(() => {
    if (points.length > 0) onAggregated(points);
  }, [pointsKey]);

  if (configErrors.length > 0 || view === undefined) {
    return (
      <MessageBar intent="error" layout="multiline" role="alert">
        <MessageBarBody>
          <MessageBarTitle>This dashboard could not be rendered because its view definition is invalid.</MessageBarTitle>
          <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
            {(configErrors.length > 0 ? configErrors : ["No view definition was provided."]).map((error, index) => (
              <li key={index}>{error}</li>
            ))}
          </ul>
        </MessageBarBody>
      </MessageBar>
    );
  }

  const heading = title !== "" ? title : view.name;
  const Chart: React.FC<ChartProps> | undefined = CHART_REGISTRY[view.chartType];

  const handleSelect = (point: GroupedPoint | undefined): void => {
    setSelectedKey(point?.key);
    onSelect(point);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
      {heading !== "" && (
        <Text weight="semibold" size={400}>
          {heading}
        </Text>
      )}
      {isLoading ? (
        <Text size={200}>Loading…</Text>
      ) : filteredRows.length === 0 && showEmptyState ? (
        <MessageBar intent="info">
          <MessageBarBody>{view.emptyMessage ?? "No records match the current view."}</MessageBarBody>
        </MessageBar>
      ) : Chart === undefined ? (
        <MessageBar intent="error" role="alert">
          <MessageBarBody>
            {`Chart type "${view.chartType}" has no renderer registered. See CHART_REGISTRY in components/charts.tsx.`}
          </MessageBarBody>
        </MessageBar>
      ) : (
        <Chart
          view={view}
          points={points}
          rows={filteredRows}
          columnLabels={columnLabels}
          palette={palette.length > 0 ? palette : DEFAULT_PALETTE}
          height={height}
          onSelect={handleSelect}
          selectedKey={selectedKey}
        />
      )}
    </div>
  );
};
