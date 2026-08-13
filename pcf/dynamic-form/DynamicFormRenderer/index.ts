import * as React from "react";
import { IInputs, IOutputs } from "./generated/ManifestTypes";
import { DynamicForm } from "./components/DynamicForm";
import {
  ChoiceOption,
  FieldOverrides,
  FormSchema,
  FormValues,
  applyOverrides,
  parseFormSchema,
  parseOptionCatalog,
  parseOverrides,
  parseValues,
} from "./schema/formSchema";
import { ValidationError } from "./schema/validate";

/**
 * Dynamic Form Renderer - renders a form from a JSON schema supplied by the Dataverse
 * Configuration table and returns the entered values as JSON.
 *
 * Data flow:
 *   cfs_appconfig (FormSchema row) -> canvas app variable -> schemaJson input property
 *   -> parseFormSchema()/applyOverrides() -> React tree -> valuesJson / isValid outputs
 *   -> Power Fx Patch() to the target table.
 */
export class DynamicFormRenderer implements ComponentFramework.ReactControl<IInputs, IOutputs> {
  private notifyOutputChanged!: () => void;
  private values: FormValues = {};
  private validationErrors: ValidationError[] = [];
  private configErrors: string[] = [];
  /** Serialised schema of the last render, used to detect config changes without re-parsing. */
  private lastSchemaJson: string | undefined;
  private lastOverridesJson: string | undefined;
  private schema: FormSchema | undefined;
  private overrides: FieldOverrides = {};
  private optionCatalog: Record<string, ChoiceOption[]> = {};

  public init(
    _context: ComponentFramework.Context<IInputs>,
    notifyOutputChanged: () => void
  ): void {
    this.notifyOutputChanged = notifyOutputChanged;
  }

  public updateView(context: ComponentFramework.Context<IInputs>): React.ReactElement {
    const schemaJson = context.parameters.schemaJson.raw ?? "";
    const overridesJson = context.parameters.overridesJson.raw ?? "";
    const optionsJson = context.parameters.optionsJson.raw ?? "";
    const incomingValuesJson = context.parameters.valuesJson.raw ?? "";

    if (schemaJson !== this.lastSchemaJson || overridesJson !== this.lastOverridesJson) {
      this.lastSchemaJson = schemaJson;
      this.lastOverridesJson = overridesJson;
      this.configErrors = [];
      const schemaResult = parseFormSchema(schemaJson);
      const overridesResult = parseOverrides(overridesJson);
      if (!schemaResult.ok) this.configErrors.push(...schemaResult.errors);
      if (!overridesResult.ok) this.configErrors.push(...overridesResult.errors);
      if (schemaResult.ok && overridesResult.ok) {
        this.overrides = overridesResult.value;
        this.schema = applyOverrides(schemaResult.value, this.overrides);
      } else {
        this.schema = undefined;
      }
      // Config changed: adopt whatever the app currently holds as the value set.
      this.values = parseValues(incomingValuesJson);
      this.notifyOutputChanged();
    }

    const optionsResult = parseOptionCatalog(optionsJson);
    if (optionsResult.ok) {
      this.optionCatalog = optionsResult.value;
    } else if (!this.configErrors.some((error) => error.startsWith("Options"))) {
      this.configErrors = [...this.configErrors, ...optionsResult.errors];
    }

    return React.createElement(DynamicForm, {
      schema: this.schema,
      configErrors: this.configErrors,
      values: this.values,
      optionCatalog: this.optionCatalog,
      columnsPerRow: context.parameters.columnsPerRow.raw ?? 1,
      readOnly: context.parameters.readOnlyMode.raw === true,
      showValidationSummary: context.parameters.showValidationSummary.raw === true,
      onValuesChanged: (values: FormValues, errors: ValidationError[]) => {
        this.values = values;
        this.validationErrors = errors;
        this.notifyOutputChanged();
      },
    });
  }

  public getOutputs(): IOutputs {
    return {
      valuesJson: JSON.stringify(this.values),
      isValid: this.configErrors.length === 0 && this.validationErrors.length === 0,
      validationErrorsJson: JSON.stringify(this.validationErrors),
      configError: this.configErrors.join(" "),
    };
  }

  public destroy(): void {
    // No imperative resources to release: the platform unmounts the React tree.
  }
}
