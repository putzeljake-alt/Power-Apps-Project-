/**
 * Form schema contract + validating parser.
 *
 * The JSON parsed here is authored by makers in the Dataverse Configuration table
 * (cfs_appconfig, cfs_configtype = FormSchema) and handed to the control through the
 * `schemaJson` input property. Nothing in this file knows about a specific business table.
 *
 * ADD NEW FIELD TYPE HERE (step 1 of 2):
 *   - add the literal to FIELD_TYPES below,
 *   - then render it in ../components/FieldRenderer.tsx (step 2).
 */

export const FIELD_TYPES = [
  "text",
  "multiline",
  "number",
  "currency",
  "date",
  "datetime",
  "boolean",
  "choice",
  "multichoice",
  "lookup",
  "email",
  "url",
  // ADD NEW FIELD TYPE HERE
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export interface ChoiceOption {
  /** Dataverse choice value, or the GUID of the looked-up row. */
  value: string | number;
  label: string;
}

export interface FormFieldSchema {
  /** Dataverse logical name, e.g. cfs_status. Used as the key in the emitted values object. */
  logicalName: string;
  label: string;
  type: FieldType;
  required: boolean;
  visible: boolean;
  readOnly: boolean;
  order: number;
  placeholder?: string;
  helpText?: string;
  /** Numeric/text validation hints, all optional. */
  min?: number;
  max?: number;
  maxLength?: number;
  /** Regular expression source the value must match (validated as a string, never eval'd). */
  pattern?: string;
  /** Inline options; alternatively supply them at runtime through the optionsJson property. */
  options?: ChoiceOption[];
  /** Key to look the options up by inside optionsJson. Defaults to logicalName. */
  optionsKey?: string;
  /** 1..n grid columns this field spans. */
  columnSpan?: number;
  /** Optional section header the field is rendered under. */
  group?: string;
}

export interface FormSchema {
  /** Schema contract version. Bump when the shape changes so old config fails loudly. */
  version: number;
  name: string;
  description?: string;
  fields: FormFieldSchema[];
}

export const SUPPORTED_SCHEMA_VERSION = 1;

export type FieldValue = string | number | boolean | null | (string | number)[];
export type FormValues = Record<string, FieldValue>;

/** Partial per-field overrides merged on top of the schema (labels, visibility, requiredness). */
export type FieldOverrides = Record<
  string,
  Partial<Pick<FormFieldSchema, "label" | "visible" | "required" | "readOnly" | "order" | "helpText">>
>;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function readBool(source: Record<string, unknown>, key: string, fallback: boolean, errors: string[], path: string): boolean {
  const raw = source[key];
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== "boolean") {
    errors.push(`${path}.${key} must be a boolean.`);
    return fallback;
  }
  return raw;
}

function readOptionalNumber(source: Record<string, unknown>, key: string, errors: string[], path: string): number | undefined {
  const raw = source[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "number" || Number.isNaN(raw)) {
    errors.push(`${path}.${key} must be a number.`);
    return undefined;
  }
  return raw;
}

function readOptionalString(source: Record<string, unknown>, key: string, errors: string[], path: string): string | undefined {
  const raw = source[key];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") {
    errors.push(`${path}.${key} must be a string.`);
    return undefined;
  }
  return raw;
}

function parseOptions(raw: unknown, errors: string[], path: string): ChoiceOption[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    errors.push(`${path}.options must be an array.`);
    return undefined;
  }
  const options: ChoiceOption[] = [];
  raw.forEach((entry, index) => {
    if (!isRecord(entry)) {
      errors.push(`${path}.options[${index}] must be an object with value and label.`);
      return;
    }
    const value = entry.value;
    const label = entry.label;
    if (typeof value !== "string" && typeof value !== "number") {
      errors.push(`${path}.options[${index}].value must be a string or number.`);
      return;
    }
    if (typeof label !== "string") {
      errors.push(`${path}.options[${index}].label must be a string.`);
      return;
    }
    options.push({ value, label });
  });
  return options;
}

function parseField(raw: unknown, index: number, errors: string[]): FormFieldSchema | undefined {
  const path = `fields[${index}]`;
  if (!isRecord(raw)) {
    errors.push(`${path} must be an object.`);
    return undefined;
  }
  const logicalName = raw.logicalName;
  if (typeof logicalName !== "string" || logicalName.trim() === "") {
    errors.push(`${path}.logicalName is required and must be a non-empty string.`);
    return undefined;
  }
  const type = raw.type;
  if (typeof type !== "string" || !(FIELD_TYPES as readonly string[]).includes(type)) {
    errors.push(
      `${path}.type "${String(type)}" is not supported. Supported types: ${FIELD_TYPES.join(", ")}.`
    );
    return undefined;
  }
  const label = typeof raw.label === "string" && raw.label !== "" ? raw.label : logicalName;
  const field: FormFieldSchema = {
    logicalName,
    label,
    type: type as FieldType,
    required: readBool(raw, "required", false, errors, path),
    visible: readBool(raw, "visible", true, errors, path),
    readOnly: readBool(raw, "readOnly", false, errors, path),
    order: readOptionalNumber(raw, "order", errors, path) ?? index,
    placeholder: readOptionalString(raw, "placeholder", errors, path),
    helpText: readOptionalString(raw, "helpText", errors, path),
    min: readOptionalNumber(raw, "min", errors, path),
    max: readOptionalNumber(raw, "max", errors, path),
    maxLength: readOptionalNumber(raw, "maxLength", errors, path),
    pattern: readOptionalString(raw, "pattern", errors, path),
    options: parseOptions(raw.options, errors, path),
    optionsKey: readOptionalString(raw, "optionsKey", errors, path),
    columnSpan: readOptionalNumber(raw, "columnSpan", errors, path),
    group: readOptionalString(raw, "group", errors, path),
  };
  if (field.pattern !== undefined) {
    try {
      new RegExp(field.pattern);
    } catch {
      errors.push(`${path}.pattern is not a valid regular expression.`);
    }
  }
  if ((field.type === "choice" || field.type === "multichoice") && field.options === undefined && field.optionsKey === undefined) {
    // Not fatal: options may arrive through optionsJson keyed by logicalName.
    field.optionsKey = field.logicalName;
  }
  return field;
}

/** Parses and validates a form schema. Never throws: callers render the returned errors. */
export function parseFormSchema(rawJson: string | null | undefined): ParseResult<FormSchema> {
  if (rawJson === null || rawJson === undefined || rawJson.trim() === "") {
    return { ok: false, errors: ["No form schema was supplied. Set the schemaJson property to a FormSchema JSON document."] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    return { ok: false, errors: [`Form schema is not valid JSON: ${(error as Error).message}`] };
  }
  if (!isRecord(parsed)) {
    return { ok: false, errors: ["Form schema must be a JSON object."] };
  }
  const errors: string[] = [];
  const version = parsed.version;
  if (typeof version !== "number") {
    errors.push("version is required and must be a number.");
  } else if (version !== SUPPORTED_SCHEMA_VERSION) {
    errors.push(`version ${version} is not supported by this control build (expected ${SUPPORTED_SCHEMA_VERSION}).`);
  }
  const name = typeof parsed.name === "string" ? parsed.name : "";
  const rawFields = parsed.fields;
  if (!Array.isArray(rawFields)) {
    errors.push("fields is required and must be an array.");
    return { ok: false, errors };
  }
  if (rawFields.length === 0) {
    errors.push("fields must contain at least one field.");
  }
  const fields: FormFieldSchema[] = [];
  const seen = new Set<string>();
  rawFields.forEach((raw, index) => {
    const field = parseField(raw, index, errors);
    if (field === undefined) return;
    if (seen.has(field.logicalName)) {
      errors.push(`fields[${index}].logicalName "${field.logicalName}" is duplicated.`);
      return;
    }
    seen.add(field.logicalName);
    fields.push(field);
  });
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  fields.sort((a, b) => a.order - b.order);
  return {
    ok: true,
    value: {
      version: SUPPORTED_SCHEMA_VERSION,
      name,
      description: typeof parsed.description === "string" ? parsed.description : undefined,
      fields,
    },
  };
}

/** Parses the optional overrides document. Malformed overrides are reported, never applied silently. */
export function parseOverrides(rawJson: string | null | undefined): ParseResult<FieldOverrides> {
  if (rawJson === null || rawJson === undefined || rawJson.trim() === "") {
    return { ok: true, value: {} };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    return { ok: false, errors: [`Overrides are not valid JSON: ${(error as Error).message}`] };
  }
  if (!isRecord(parsed)) {
    return { ok: false, errors: ["Overrides must be a JSON object keyed by logical name."] };
  }
  const errors: string[] = [];
  const result: FieldOverrides = {};
  for (const [logicalName, value] of Object.entries(parsed)) {
    if (!isRecord(value)) {
      errors.push(`overrides.${logicalName} must be an object.`);
      continue;
    }
    result[logicalName] = {
      label: readOptionalString(value, "label", errors, `overrides.${logicalName}`),
      helpText: readOptionalString(value, "helpText", errors, `overrides.${logicalName}`),
      visible: value.visible === undefined ? undefined : readBool(value, "visible", true, errors, `overrides.${logicalName}`),
      required: value.required === undefined ? undefined : readBool(value, "required", false, errors, `overrides.${logicalName}`),
      readOnly: value.readOnly === undefined ? undefined : readBool(value, "readOnly", false, errors, `overrides.${logicalName}`),
      order: readOptionalNumber(value, "order", errors, `overrides.${logicalName}`),
    };
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: result };
}

/** Parses runtime choice/lookup options: { "cfs_status": [{ "value": 1, "label": "In Progress" }] }. */
export function parseOptionCatalog(rawJson: string | null | undefined): ParseResult<Record<string, ChoiceOption[]>> {
  if (rawJson === null || rawJson === undefined || rawJson.trim() === "") {
    return { ok: true, value: {} };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    return { ok: false, errors: [`Options are not valid JSON: ${(error as Error).message}`] };
  }
  if (!isRecord(parsed)) {
    return { ok: false, errors: ["Options must be a JSON object keyed by logical name."] };
  }
  const errors: string[] = [];
  const catalog: Record<string, ChoiceOption[]> = {};
  for (const [key, value] of Object.entries(parsed)) {
    const options = parseOptions(value, errors, `options.${key}`);
    if (options !== undefined) catalog[key] = options;
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: catalog };
}

/** Parses previously stored values. Unknown keys are kept so partial schemas never lose data. */
export function parseValues(rawJson: string | null | undefined): FormValues {
  if (rawJson === null || rawJson === undefined || rawJson.trim() === "") return {};
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isRecord(parsed)) return {};
    const values: FormValues = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (
        value === null ||
        typeof value === "string" ||
        typeof value === "number" ||
        typeof value === "boolean" ||
        Array.isArray(value)
      ) {
        values[key] = value as FieldValue;
      }
    }
    return values;
  } catch {
    return {};
  }
}

/** Applies overrides and drops hidden fields. This is the single place visibility is decided. */
export function applyOverrides(schema: FormSchema, overrides: FieldOverrides): FormSchema {
  const fields = schema.fields
    .map((field) => {
      const override = overrides[field.logicalName];
      return override === undefined ? field : { ...field, ...stripUndefined(override) };
    })
    .sort((a, b) => a.order - b.order);
  return { ...schema, fields };
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, entry] of Object.entries(value) as [keyof T, T[keyof T]][]) {
    if (entry !== undefined) result[key] = entry;
  }
  return result;
}

export function resolveOptions(field: FormFieldSchema, catalog: Record<string, ChoiceOption[]>): ChoiceOption[] {
  if (field.options !== undefined && field.options.length > 0) return field.options;
  const key = field.optionsKey ?? field.logicalName;
  return catalog[key] ?? [];
}
