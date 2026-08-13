/**
 * Visible failure state. Malformed configuration must never render a blank control: makers need to
 * see exactly which JSON key is wrong while they are editing the Configuration row.
 */
import * as React from "react";
import { MessageBar, MessageBarBody, MessageBarTitle } from "@fluentui/react-components";

export interface ConfigErrorStateProps {
  title: string;
  errors: string[];
}

export const ConfigErrorState: React.FC<ConfigErrorStateProps> = ({ title, errors }) => (
  <MessageBar intent="error" layout="multiline" role="alert">
    <MessageBarBody>
      <MessageBarTitle>{title}</MessageBarTitle>
      <ul style={{ margin: "4px 0 0 16px", padding: 0 }}>
        {errors.map((error, index) => (
          <li key={index}>{error}</li>
        ))}
      </ul>
    </MessageBarBody>
  </MessageBar>
);
