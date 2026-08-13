/**
 * Maps a schema field type to a Fluent UI input.
 *
 * ADD NEW FIELD TYPE HERE (step 2 of 2): add a `case` to the switch below after registering the
 * literal in ../schema/formSchema.ts. Everything else (layout, validation plumbing, output
 * serialisation) is type agnostic.
 */
import * as React from "react";
import {
  Checkbox,
  Dropdown,
  Field,
  Input,
  Option,
  Textarea,
} from "@fluentui/react-components";
import { ChoiceOption, FieldValue, FormFieldSchema } from "../schema/formSchema";

export interface FieldRendererProps {
  field: FormFieldSchema;
  value: FieldValue | undefined;
  options: ChoiceOption[];
  error: string | undefined;
  disabled: boolean;
  onChange: (logicalName: string, value: FieldValue) => void;
}

const asString = (value: FieldValue | undefined): string => {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(String).join(",");
  return String(value);
};

const asArray = (value: FieldValue | undefined): string[] => {
  if (Array.isArray(value)) return value.map(String);
  if (value === undefined || value === null || value === "") return [];
  return [String(value)];
};

/** Dataverse choice values are numeric; keep them numeric on the way out when possible. */
const coerceOptionValue = (raw: string, options: ChoiceOption[]): string | number => {
  const match = options.find((option) => String(option.value) === raw);
  return match === undefined ? raw : match.value;
};

export const FieldRenderer: React.FC<FieldRendererProps> = ({
  field,
  value,
  options,
  error,
  disabled,
  onChange,
}) => {
  const readOnly = disabled || field.readOnly;
  const commonFieldProps = {
    label: field.label,
    required: field.required,
    hint: field.helpText,
    validationState: error === undefined ? ("none" as const) : ("error" as const),
    validationMessage: error,
  };

  const control = ((): React.ReactElement => {
    switch (field.type) {
      case "multiline":
        return (
          <Textarea
            id={field.logicalName}
            value={asString(value)}
            placeholder={field.placeholder}
            disabled={readOnly}
            resize="vertical"
            onChange={(_event, data) => onChange(field.logicalName, data.value)}
          />
        );
      case "number":
      case "currency":
        return (
          <Input
            id={field.logicalName}
            type="number"
            value={asString(value)}
            placeholder={field.placeholder}
            disabled={readOnly}
            onChange={(_event, data) =>
              onChange(field.logicalName, data.value === "" ? null : Number(data.value))
            }
          />
        );
      case "date":
        return (
          <Input
            id={field.logicalName}
            type="date"
            value={asString(value).slice(0, 10)}
            disabled={readOnly}
            onChange={(_event, data) => onChange(field.logicalName, data.value === "" ? null : data.value)}
          />
        );
      case "datetime":
        return (
          <Input
            id={field.logicalName}
            type="datetime-local"
            value={asString(value).slice(0, 16)}
            disabled={readOnly}
            onChange={(_event, data) => onChange(field.logicalName, data.value === "" ? null : data.value)}
          />
        );
      case "boolean":
        return (
          <Checkbox
            id={field.logicalName}
            checked={value === true}
            disabled={readOnly}
            label={field.placeholder}
            onChange={(_event, data) => onChange(field.logicalName, data.checked === true)}
          />
        );
      case "choice":
      case "lookup":
        return (
          <Dropdown
            id={field.logicalName}
            disabled={readOnly}
            placeholder={field.placeholder ?? "Select an option"}
            selectedOptions={asArray(value)}
            value={options.find((option) => String(option.value) === asString(value))?.label ?? ""}
            onOptionSelect={(_event, data) =>
              onChange(
                field.logicalName,
                data.optionValue === undefined ? null : coerceOptionValue(data.optionValue, options)
              )
            }
          >
            {options.map((option) => (
              <Option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </Option>
            ))}
          </Dropdown>
        );
      case "multichoice":
        return (
          <Dropdown
            id={field.logicalName}
            multiselect
            disabled={readOnly}
            placeholder={field.placeholder ?? "Select options"}
            selectedOptions={asArray(value)}
            value={options
              .filter((option) => asArray(value).includes(String(option.value)))
              .map((option) => option.label)
              .join(", ")}
            onOptionSelect={(_event, data) =>
              onChange(
                field.logicalName,
                data.selectedOptions.map((raw) => coerceOptionValue(raw, options))
              )
            }
          >
            {options.map((option) => (
              <Option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </Option>
            ))}
          </Dropdown>
        );
      case "email":
      case "url":
      case "text":
      default:
        return (
          <Input
            id={field.logicalName}
            type={field.type === "email" ? "email" : field.type === "url" ? "url" : "text"}
            value={asString(value)}
            placeholder={field.placeholder}
            disabled={readOnly}
            maxLength={field.maxLength}
            onChange={(_event, data) => onChange(field.logicalName, data.value)}
          />
        );
    }
  })();

  return <Field {...commonFieldProps}>{control}</Field>;
};
