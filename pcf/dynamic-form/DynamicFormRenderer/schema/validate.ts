/**
 * Per-field value validation. Runs on every change so the control can gate the app's Submit button
 * through the `isValid` output property.
 *
 * ADD NEW VALIDATION RULE HERE: extend validateField below (and document the schema keyword in
 * docs/customization-guide.md).
 */
import { FieldValue, FormFieldSchema, FormSchema, FormValues } from "./formSchema";

export interface ValidationError {
  logicalName: string;
  label: string;
  message: string;
}

const isEmpty = (value: FieldValue | undefined): boolean =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateField(field: FormFieldSchema, value: FieldValue | undefined): string | undefined {
  if (isEmpty(value)) {
    return field.required ? `${field.label} is required.` : undefined;
  }
  switch (field.type) {
    case "number":
    case "currency": {
      const numeric = typeof value === "number" ? value : Number(value);
      if (Number.isNaN(numeric)) return `${field.label} must be a number.`;
      if (field.min !== undefined && numeric < field.min) return `${field.label} must be at least ${field.min}.`;
      if (field.max !== undefined && numeric > field.max) return `${field.label} must be at most ${field.max}.`;
      return undefined;
    }
    case "date":
    case "datetime": {
      if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
        return `${field.label} must be a valid date.`;
      }
      return undefined;
    }
    case "email": {
      if (typeof value !== "string" || !EMAIL_PATTERN.test(value)) return `${field.label} must be a valid email address.`;
      return undefined;
    }
    case "url": {
      if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return `${field.label} must start with http:// or https://.`;
      return undefined;
    }
    case "text":
    case "multiline": {
      if (typeof value !== "string") return `${field.label} must be text.`;
      if (field.maxLength !== undefined && value.length > field.maxLength) {
        return `${field.label} must be ${field.maxLength} characters or fewer.`;
      }
      if (field.pattern !== undefined && !new RegExp(field.pattern).test(value)) {
        return `${field.label} is not in the expected format.`;
      }
      return undefined;
    }
    // boolean / choice / multichoice / lookup only need the required check above.
    default:
      return undefined;
  }
}

export function validateForm(schema: FormSchema, values: FormValues): ValidationError[] {
  const errors: ValidationError[] = [];
  for (const field of schema.fields) {
    if (!field.visible || field.readOnly) continue;
    const message = validateField(field, values[field.logicalName]);
    if (message !== undefined) {
      errors.push({ logicalName: field.logicalName, label: field.label, message });
    }
  }
  return errors;
}
