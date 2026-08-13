/**
 * Layout + state container for the dynamic form. Purely schema driven: it never references a
 * business column by name.
 */
import * as React from "react";
import { MessageBar, MessageBarBody, MessageBarTitle, Text } from "@fluentui/react-components";
import { ConfigErrorState } from "./ConfigErrorState";
import { FieldRenderer } from "./FieldRenderer";
import {
  ChoiceOption,
  FieldValue,
  FormSchema,
  FormValues,
  resolveOptions,
} from "../schema/formSchema";
import { ValidationError, validateForm } from "../schema/validate";

export interface DynamicFormProps {
  schema: FormSchema | undefined;
  configErrors: string[];
  values: FormValues;
  optionCatalog: Record<string, ChoiceOption[]>;
  columnsPerRow: number;
  readOnly: boolean;
  showValidationSummary: boolean;
  onValuesChanged: (values: FormValues, errors: ValidationError[]) => void;
}

export const DynamicForm: React.FC<DynamicFormProps> = ({
  schema,
  configErrors,
  values,
  optionCatalog,
  columnsPerRow,
  readOnly,
  showValidationSummary,
  onValuesChanged,
}) => {
  const [touched, setTouched] = React.useState<Record<string, boolean>>({});

  if (configErrors.length > 0 || schema === undefined) {
    return (
      <ConfigErrorState
        title="This form could not be rendered because its configuration is invalid."
        errors={configErrors.length > 0 ? configErrors : ["No schema was provided."]}
      />
    );
  }

  const errors: ValidationError[] = validateForm(schema, values);
  const errorsByField = new Map(errors.map((error) => [error.logicalName, error.message]));

  const handleChange = (logicalName: string, value: FieldValue): void => {
    setTouched((previous) => ({ ...previous, [logicalName]: true }));
    const next: FormValues = { ...values, [logicalName]: value };
    onValuesChanged(next, validateForm(schema, next));
  };

  const visibleFields = schema.fields.filter((field) => field.visible);
  const columns = Math.min(Math.max(columnsPerRow, 1), 4);
  const groups = groupFields(visibleFields.map((field) => field.group ?? ""));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      {showValidationSummary && errors.length > 0 && (
        <MessageBar intent="warning" layout="multiline">
          <MessageBarBody>
            <MessageBarTitle>{errors.length} field(s) need attention</MessageBarTitle>
            <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
              {errors.map((error) => (
                <li key={error.logicalName}>{error.message}</li>
              ))}
            </ul>
          </MessageBarBody>
        </MessageBar>
      )}
      {groups.map((group) => (
        <div key={group} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {group !== "" && (
            <Text weight="semibold" size={400}>
              {group}
            </Text>
          )}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gap: 12,
            }}
          >
            {visibleFields
              .filter((field) => (field.group ?? "") === group)
              .map((field) => (
                <div
                  key={field.logicalName}
                  style={{ gridColumn: `span ${Math.min(field.columnSpan ?? 1, columns)}` }}
                >
                  <FieldRenderer
                    field={field}
                    value={values[field.logicalName]}
                    options={resolveOptions(field, optionCatalog)}
                    error={touched[field.logicalName] === true ? errorsByField.get(field.logicalName) : undefined}
                    disabled={readOnly}
                    onChange={handleChange}
                  />
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
};

function groupFields(groupNames: string[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const name of groupNames) {
    if (seen.has(name)) continue;
    seen.add(name);
    ordered.push(name);
  }
  return ordered;
}
