#!/usr/bin/env python3
"""Generates the Dataverse table metadata (Entity.xml / FormXml / SavedQueries) under
solution/src for the Configurable Starter solution.

This is a *maker convenience* helper: the generated XML is committed to the repo and is the
source of truth consumed by `pac solution pack`. Re-run it only when you want to add a column
to a table without a live environment (otherwise add the column in the maker portal and run
`pac solution sync`).

ADD NEW COLUMN HERE -> edit the RECORD_COLUMNS / CONFIG_COLUMNS / REFERENCE_COLUMNS lists below.
"""
from __future__ import annotations

import os
import uuid
from dataclasses import dataclass, field
from typing import Optional

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "solution", "src")
LCID = "1033"


def det_guid(seed: str) -> str:
    """Deterministic GUID so regenerating the metadata produces a stable diff."""
    return str(uuid.uuid5(uuid.UUID("2f1b8a1e-6a5e-4c2e-9a1f-2d4b6c8e0a11"), seed))


@dataclass
class Col:
    name: str  # logical name, lower case
    display: str
    type: str  # nvarchar | memo | decimal | datetime | picklist | bit | int | lookup | primarykey
    description: str = ""
    required: str = "none"  # none | recommended | required
    length: int = 100
    optionset: Optional[str] = None  # global option set logical name for picklist
    lookup_to: Optional[str] = None  # target entity logical name for lookup
    precision: int = 2
    max_value: str = "100000000000"
    min_value: str = "-100000000000"
    format: str = "text"
    audit: bool = True

    @property
    def physical(self) -> str:
        return self.name


@dataclass
class Table:
    logical: str
    schema: str
    display: str
    plural: str
    description: str
    columns: list = field(default_factory=list)
    primary_name: str = ""


RECORD_COLUMNS = [
    Col("cfs_name", "Title", "nvarchar", "Primary title of the record.", required="required", length=200),
    Col("cfs_description", "Description", "memo", "Free text notes.", length=4000),
    Col("cfs_amount", "Amount", "decimal", "Numeric amount used by dashboard aggregations."),
    Col("cfs_duedate", "Due Date", "datetime", "Date the record is due."),
    Col("cfs_status", "Status", "picklist", "Lifecycle status.", optionset="cfs_recordstatus"),
    Col("cfs_priority", "Priority", "picklist", "Relative priority.", optionset="cfs_recordpriority"),
    Col("cfs_isflagged", "Flagged", "bit", "Marks the record for attention."),
    Col("cfs_externalid", "External Id", "nvarchar", "Identifier in the system of record.", length=100),
    Col("cfs_referencedataid", "Category", "lookup", "Extensible lookup to Reference Data.",
        lookup_to="cfs_referencedata"),
    # ADD NEW RECORD COLUMN HERE (then add a matching Configuration row - see docs/customization-guide.md)
]

CONFIG_COLUMNS = [
    Col("cfs_name", "Config Key", "nvarchar", "Unique configuration key, e.g. FormSchema.Default.",
        required="required", length=200),
    Col("cfs_value", "Value", "memo", "Configuration payload. JSON for schema/view rows.", length=100000),
    Col("cfs_configtype", "Config Type", "picklist", "What the row configures.", optionset="cfs_configtype",
        required="required"),
    Col("cfs_targettable", "Target Table", "nvarchar", "Logical name of the table the row applies to.",
        length=100),
    Col("cfs_sequence", "Sequence", "int", "Ordering hint for the consuming screen."),
    Col("cfs_isactive", "Is Active", "bit", "Only active rows are read at app start."),
    # ADD NEW CONFIGURATION COLUMN HERE
]

REFERENCE_COLUMNS = [
    Col("cfs_name", "Reference Name", "nvarchar", "Display value shown in lookups.", required="required",
        length=200),
    Col("cfs_group", "Group", "nvarchar", "Groups reference values so one table serves many lookups.",
        length=100),
    Col("cfs_sortorder", "Sort Order", "int", "Ordering inside a group."),
    Col("cfs_isactive", "Is Active", "bit", "Inactive values are hidden from pickers."),
]

TABLES = [
    Table("cfs_record", "cfs_Record", "Record", "Records",
          "Generic business record rendered by the configurable form.", RECORD_COLUMNS, "cfs_name"),
    Table("cfs_appconfig", "cfs_AppConfig", "App Configuration", "App Configurations",
          "Configuration rows that drive fields, views and workflow behaviour.", CONFIG_COLUMNS, "cfs_name"),
    Table("cfs_referencedata", "cfs_ReferenceData", "Reference Data", "Reference Data",
          "Extensible lookup values shared across record columns.", REFERENCE_COLUMNS, "cfs_name"),
]

OPTION_SETS = {
    "cfs_recordstatus": ("Record Status", [
        (0, "New"), (1, "In Progress"), (2, "Blocked"), (3, "Complete"),
        # ADD NEW STATUS OPTION HERE
    ]),
    "cfs_recordpriority": ("Record Priority", [(0, "Low"), (1, "Medium"), (2, "High"), (3, "Critical")]),
    "cfs_configtype": ("Configuration Type", [
        (0, "FormSchema"), (1, "ViewDefinition"), (2, "WorkflowToggle"), (3, "LabelOverride"),
        (4, "OptionCatalog"),
        # ADD NEW CONFIGURATION TYPE HERE
    ]),
}

OPTION_VALUE_PREFIX = 47372  # matches CustomizationOptionValuePrefix in Solution.xml


def option_value(optionset: str, index: int) -> int:
    base = {"cfs_recordstatus": 0, "cfs_recordpriority": 100, "cfs_configtype": 200}[optionset]
    return OPTION_VALUE_PREFIX * 10000 + base + index


COMMON_ATTR_FLAGS = """      <ValidForUpdateApi>1</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>1</ValidForCreateApi>
      <IsCustomField>1</IsCustomField>
      <IsAuditEnabled>{audit}</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <CanModifySearchSettings>1</CanModifySearchSettings>
      <CanModifyRequirementLevelSettings>1</CanModifyRequirementLevelSettings>
      <CanModifyAdditionalSettings>1</CanModifyAdditionalSettings>
      <IsGlobalFilterEnabled>0</IsGlobalFilterEnabled>
      <IsSortableEnabled>0</IsSortableEnabled>
      <IsDataSourceSecret>0</IsDataSourceSecret>
      <AutoNumberFormat />
      <IsSearchable>0</IsSearchable>
      <IsFilterable>0</IsFilterable>
      <IsRetrievable>0</IsRetrievable>
      <IsLocalizable>0</IsLocalizable>"""


def names_block(display: str, description: str, indent: str = "      ") -> str:
    return (f"{indent}<displaynames>\n"
            f"{indent}  <displayname description=\"{display}\" languagecode=\"{LCID}\" />\n"
            f"{indent}</displaynames>\n"
            f"{indent}<Descriptions>\n"
            f"{indent}  <Description description=\"{description}\" languagecode=\"{LCID}\" />\n"
            f"{indent}</Descriptions>")


def attribute_xml(table: Table, col: Col) -> str:
    flags = COMMON_ATTR_FLAGS.format(audit=1 if col.audit else 0)
    mask = ["ValidForAdvancedFind", "ValidForForm", "ValidForGrid"]
    if col.name == table.primary_name:
        mask.insert(0, "PrimaryName")
    head = (f"    <attribute PhysicalName=\"{col.physical}\">\n"
            f"      <Type>{col.type}</Type>\n"
            f"      <Name>{col.name}</Name>\n"
            f"      <LogicalName>{col.name}</LogicalName>\n"
            f"      <RequiredLevel>{'systemrequired' if col.name == table.primary_name else col.required}</RequiredLevel>\n"
            f"      <DisplayMask>{'|'.join(mask)}</DisplayMask>\n"
            f"      <ImeMode>auto</ImeMode>\n"
            f"{flags}\n")
    body = ""
    if col.type == "nvarchar":
        body = (f"      <Length>{col.length}</Length>\n"
                f"      <MaxLength>{col.length}</MaxLength>\n"
                f"      <Format>{col.format}</Format>\n")
    elif col.type == "memo":
        body = (f"      <Length>{col.length}</Length>\n"
                f"      <MaxLength>{col.length}</MaxLength>\n"
                f"      <Format>textarea</Format>\n")
    elif col.type == "decimal":
        body = (f"      <MinValue>{col.min_value}</MinValue>\n"
                f"      <MaxValue>{col.max_value}</MaxValue>\n"
                f"      <Accuracy>{col.precision}</Accuracy>\n")
    elif col.type == "int":
        body = ("      <MinValue>-2147483648</MinValue>\n"
                "      <MaxValue>2147483647</MaxValue>\n"
                "      <Format>none</Format>\n")
    elif col.type == "datetime":
        body = ("      <Format>date</Format>\n"
                "      <Behavior>1</Behavior>\n"
                "      <CanChangeDateTimeBehavior>1</CanChangeDateTimeBehavior>\n")
    elif col.type == "bit":
        body = ("      <optionset Name=\"{name}\">\n"
                "        <OptionSetType>bit</OptionSetType>\n"
                "        <IsGlobal>0</IsGlobal>\n"
                "        <IsCustomizable>1</IsCustomizable>\n"
                "        <IntroducedVersion>1.0.0.0</IntroducedVersion>\n"
                "        <displaynames>\n"
                "          <displayname description=\"{display}\" languagecode=\"1033\" />\n"
                "        </displaynames>\n"
                "        <options>\n"
                "          <option value=\"0\">\n"
                "            <labels><label description=\"No\" languagecode=\"1033\" /></labels>\n"
                "          </option>\n"
                "          <option value=\"1\">\n"
                "            <labels><label description=\"Yes\" languagecode=\"1033\" /></labels>\n"
                "          </option>\n"
                "        </options>\n"
                "      </optionset>\n"
                "      <DefaultValue>0</DefaultValue>\n").format(name=f"{col.name}", display=col.display)
    elif col.type == "picklist":
        body = (f"      <OptionSetName>{col.optionset}</OptionSetName>\n"
                f"      <DefaultValue>-1</DefaultValue>\n")
    elif col.type == "lookup":
        body = (f"      <LookupStyle>single</LookupStyle>\n"
                f"      <LookupTypes />\n")
    return head + body + names_block(col.display, col.description) + "\n    </attribute>\n"


SYSTEM_ATTRS = """    <attribute PhysicalName="{pk_physical}">
      <Type>primarykey</Type>
      <Name>{pk}</Name>
      <LogicalName>{pk}</LogicalName>
      <RequiredLevel>systemrequired</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid</DisplayMask>
      <ImeMode>auto</ImeMode>
      <ValidForUpdateApi>0</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>1</ValidForCreateApi>
      <IsCustomField>1</IsCustomField>
      <IsAuditEnabled>0</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>0</IsCustomizable>
      <IsRenameable>0</IsRenameable>
      <CanModifySearchSettings>1</CanModifySearchSettings>
      <CanModifyRequirementLevelSettings>0</CanModifyRequirementLevelSettings>
      <CanModifyAdditionalSettings>1</CanModifyAdditionalSettings>
      <IsGlobalFilterEnabled>0</IsGlobalFilterEnabled>
      <IsSortableEnabled>0</IsSortableEnabled>
      <IsDataSourceSecret>0</IsDataSourceSecret>
      <AutoNumberFormat />
      <IsSearchable>0</IsSearchable>
      <IsFilterable>0</IsFilterable>
      <IsRetrievable>0</IsRetrievable>
      <IsLocalizable>0</IsLocalizable>
      <displaynames>
        <displayname description="{display}" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Unique identifier for entity instances." languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="CreatedOn">
      <Type>datetime</Type>
      <Name>createdon</Name>
      <LogicalName>createdon</LogicalName>
      <RequiredLevel>none</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>inactive</ImeMode>
      <ValidForUpdateApi>0</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>1</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>0</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <Format>datetime</Format>
      <Behavior>1</Behavior>
      <displaynames>
        <displayname description="Created On" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Date and time when the record was created." languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="ModifiedOn">
      <Type>datetime</Type>
      <Name>modifiedon</Name>
      <LogicalName>modifiedon</LogicalName>
      <RequiredLevel>none</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>inactive</ImeMode>
      <ValidForUpdateApi>0</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>1</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>0</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <Format>datetime</Format>
      <Behavior>1</Behavior>
      <displaynames>
        <displayname description="Modified On" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Date and time when the record was modified." languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="CreatedBy">
      <Type>lookup</Type>
      <Name>createdby</Name>
      <LogicalName>createdby</LogicalName>
      <RequiredLevel>none</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>auto</ImeMode>
      <ValidForUpdateApi>0</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>0</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>0</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <LookupStyle>single</LookupStyle>
      <LookupTypes />
      <displaynames>
        <displayname description="Created By" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Unique identifier of the user who created the record." languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="ModifiedBy">
      <Type>lookup</Type>
      <Name>modifiedby</Name>
      <LogicalName>modifiedby</LogicalName>
      <RequiredLevel>none</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>auto</ImeMode>
      <ValidForUpdateApi>0</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>0</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>0</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <LookupStyle>single</LookupStyle>
      <LookupTypes />
      <displaynames>
        <displayname description="Modified By" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Unique identifier of the user who modified the record." languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="OwnerId">
      <Type>owner</Type>
      <Name>ownerid</Name>
      <LogicalName>ownerid</LogicalName>
      <RequiredLevel>systemrequired</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>auto</ImeMode>
      <ValidForUpdateApi>1</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>1</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>0</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <LookupStyle>owner</LookupStyle>
      <LookupTypes />
      <displaynames>
        <displayname description="Owner" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Owner Id" languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="statecode">
      <Type>state</Type>
      <Name>statecode</Name>
      <LogicalName>statecode</LogicalName>
      <RequiredLevel>systemrequired</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>auto</ImeMode>
      <ValidForUpdateApi>1</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>0</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>1</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <optionset Name="{logical}_statecode">
        <OptionSetType>state</OptionSetType>
        <IsGlobal>0</IsGlobal>
        <IsCustomizable>0</IsCustomizable>
        <IntroducedVersion>1.0.0.0</IntroducedVersion>
        <displaynames>
          <displayname description="Status" languagecode="1033" />
        </displaynames>
        <options>
          <option value="0" ExternalValue="Active" DefaultStatus="1" Color="">
            <labels><label description="Active" languagecode="1033" /></labels>
          </option>
          <option value="1" ExternalValue="Inactive" DefaultStatus="2" Color="">
            <labels><label description="Inactive" languagecode="1033" /></labels>
          </option>
        </options>
      </optionset>
      <displaynames>
        <displayname description="Status" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Status of the record." languagecode="1033" />
      </Descriptions>
    </attribute>
    <attribute PhysicalName="statuscode">
      <Type>status</Type>
      <Name>statuscode</Name>
      <LogicalName>statuscode</LogicalName>
      <RequiredLevel>none</RequiredLevel>
      <DisplayMask>ValidForAdvancedFind|ValidForGrid|ValidForForm</DisplayMask>
      <ImeMode>auto</ImeMode>
      <ValidForUpdateApi>1</ValidForUpdateApi>
      <ValidForReadApi>1</ValidForReadApi>
      <ValidForCreateApi>1</ValidForCreateApi>
      <IsCustomField>0</IsCustomField>
      <IsAuditEnabled>1</IsAuditEnabled>
      <IsSecured>0</IsSecured>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <IsCustomizable>1</IsCustomizable>
      <IsRenameable>1</IsRenameable>
      <optionset Name="{logical}_statuscode">
        <OptionSetType>status</OptionSetType>
        <IsGlobal>0</IsGlobal>
        <IsCustomizable>1</IsCustomizable>
        <IntroducedVersion>1.0.0.0</IntroducedVersion>
        <displaynames>
          <displayname description="Status Reason" languagecode="1033" />
        </displaynames>
        <options>
          <option value="1" ExternalValue="" Color="" state="0">
            <labels><label description="Active" languagecode="1033" /></labels>
          </option>
          <option value="2" ExternalValue="" Color="" state="1">
            <labels><label description="Inactive" languagecode="1033" /></labels>
          </option>
        </options>
      </optionset>
      <displaynames>
        <displayname description="Status Reason" languagecode="1033" />
      </displaynames>
      <Descriptions>
        <Description description="Reason for the status of the record." languagecode="1033" />
      </Descriptions>
    </attribute>
"""


ENTITY_TEMPLATE = """<?xml version="1.0" encoding="utf-8"?>
<Entity>
  <Name LocalizedName="{display}" OriginalName="{display}">{schema}</Name>
  <EntityInfo>
    <entity Name="{schema}">
      <LocalizedNames>
        <LocalizedName description="{display}" languagecode="1033" />
      </LocalizedNames>
      <LocalizedCollectionNames>
        <LocalizedCollectionName description="{plural}" languagecode="1033" />
      </LocalizedCollectionNames>
      <Descriptions>
        <Description description="{description}" languagecode="1033" />
      </Descriptions>
      <attributes>
{attributes}      </attributes>
      <EntitySetName>{entity_set}</EntitySetName>
      <IsDuplicateCheckSupported>1</IsDuplicateCheckSupported>
      <IsBusinessProcessEnabled>0</IsBusinessProcessEnabled>
      <IsRenameable>1</IsRenameable>
      <IsCustomizable>1</IsCustomizable>
      <IsMappable>1</IsMappable>
      <IsCustomEntity>1</IsCustomEntity>
      <IsAvailableOffline>1</IsAvailableOffline>
      <IsAuditEnabled>1</IsAuditEnabled>
      <IsRetrieveAuditEnabled>0</IsRetrieveAuditEnabled>
      <IsRetrieveMultipleAuditEnabled>0</IsRetrieveMultipleAuditEnabled>
      <IsDocumentManagementEnabled>0</IsDocumentManagementEnabled>
      <IsConnectionsEnabled>0</IsConnectionsEnabled>
      <IsActivityParty>0</IsActivityParty>
      <IsQuickCreateEnabled>1</IsQuickCreateEnabled>
      <IsVisibleInMobile>1</IsVisibleInMobile>
      <IsVisibleInMobileClient>1</IsVisibleInMobileClient>
      <IsReadOnlyInMobileClient>0</IsReadOnlyInMobileClient>
      <IsOfflineInMobileClient>0</IsOfflineInMobileClient>
      <IsMailMergeEnabled>0</IsMailMergeEnabled>
      <OwnershipTypeMask>UserOwned</OwnershipTypeMask>
      <PrimaryNameAttribute>{primary_name}</PrimaryNameAttribute>
      <PrimaryKeyAttribute>{primary_key}</PrimaryKeyAttribute>
      <IntroducedVersion>1.0.0.0</IntroducedVersion>
      <ChangeTrackingEnabled>1</ChangeTrackingEnabled>
      <IsOptimisticConcurrencyEnabled>1</IsOptimisticConcurrencyEnabled>
      <EnforceStateTransitions>0</EnforceStateTransitions>
      <IsInteractionCentricEnabled>0</IsInteractionCentricEnabled>
      <SyncToExternalSearchIndex>0</SyncToExternalSearchIndex>
      <IconVectorName>{icon}</IconVectorName>
    </entity>
  </EntityInfo>
  <FormXml>
    <forms type="main">
      <systemform>
        <formid>{{{form_guid}}}</formid>
        <IntroducedVersion>1.0.0.0</IntroducedVersion>
        <FormPresentation>1</FormPresentation>
        <FormActivationState>1</FormActivationState>
        <form>
          <tabs>
            <tab name="general" verticallayout="true" id="{{{tab_guid}}}" IsUserDefined="0" showlabel="false">
              <labels>
                <label description="General" languagecode="1033" />
              </labels>
              <columns>
                <column width="100%">
                  <sections>
                    <section name="general_section" showlabel="false" showbar="false" IsUserDefined="0" id="{{{section_guid}}}" columns="1" labelwidth="115" celllabelalignment="Left" celllabelposition="Left">
                      <labels>
                        <label description="General" languagecode="1033" />
                      </labels>
                      <rows>
{form_rows}                      </rows>
                    </section>
                  </sections>
                </column>
              </columns>
            </tab>
          </tabs>
        </form>
        <IsCustomizable>1</IsCustomizable>
        <CanBeDeleted>1</CanBeDeleted>
      </systemform>
    </forms>
  </FormXml>
  <SavedQueries>
    <savedqueries>
      <savedquery>
        <IsCustomizable>1</IsCustomizable>
        <CanBeDeleted>1</CanBeDeleted>
        <isquickfindquery>0</isquickfindquery>
        <isprivate>0</isprivate>
        <isdefault>1</isdefault>
        <returnedtypecode>{schema}</returnedtypecode>
        <savedqueryid>{{{view_guid}}}</savedqueryid>
        <layoutxml>
          <grid name="resultset" object="1" jump="{primary_name}" select="1" icon="1" preview="1">
            <row name="result" id="{primary_key}">
{view_cells}            </row>
          </grid>
        </layoutxml>
        <querytype>0</querytype>
        <fetchxml>
          <fetch version="1.0" output-format="xml-platform" mapping="logical" distinct="false">
            <entity name="{logical}">
{view_attrs}              <order attribute="{primary_name}" descending="false" />
              <filter type="and">
                <condition attribute="statecode" operator="eq" value="0" />
              </filter>
            </entity>
          </fetch>
        </fetchxml>
        <LocalizedNames>
          <LocalizedName description="Active {plural}" languagecode="1033" />
        </LocalizedNames>
        <Descriptions>
          <Description description="Active {plural} view generated by the starter template." languagecode="1033" />
        </Descriptions>
      </savedquery>
    </savedqueries>
  </SavedQueries>
</Entity>
"""

ICONS = {
    "cfs_record": "/cfs_recordicon.svg",
    "cfs_appconfig": "/cfs_configicon.svg",
    "cfs_referencedata": "/cfs_referenceicon.svg",
}


def build_entity(table: Table) -> str:
    pk = f"{table.logical}id"
    attrs = SYSTEM_ATTRS.format(pk=pk, pk_physical=f"{table.schema}Id", display=f"{table.display}",
                                logical=table.logical)
    attrs += "".join(attribute_xml(table, c) for c in table.columns)
    form_rows = "".join(
        f"                        <row>\n"
        f"                          <cell id=\"{{{det_guid(table.logical + c.name + 'cell')}}}\" showlabel=\"true\">\n"
        f"                            <labels><label description=\"{c.display}\" languagecode=\"1033\" /></labels>\n"
        f"                            <control id=\"{c.name}\" classid=\"{{4273EDBD-AC1D-40d3-9FB2-095C621B552D}}\" datafieldname=\"{c.name}\" disabled=\"false\" />\n"
        f"                          </cell>\n"
        f"                        </row>\n"
        for c in table.columns
    )
    grid_cols = [c for c in table.columns][:5]
    view_cells = "".join(
        f"              <cell name=\"{c.name}\" width=\"150\" />\n" for c in grid_cols
    )
    view_attrs = "".join(
        f"              <attribute name=\"{c.name}\" />\n" for c in grid_cols
    ) + f"              <attribute name=\"{pk}\" />\n"
    return ENTITY_TEMPLATE.format(
        display=table.display, schema=table.schema, plural=table.plural,
        description=table.description, attributes=attrs,
        entity_set=table.logical.replace("cfs_", "cfs_") + ("es" if table.logical.endswith("s") else "s"),
        primary_name=table.primary_name, primary_key=pk, logical=table.logical,
        icon=ICONS[table.logical],
        form_guid=det_guid(table.logical + "form"), tab_guid=det_guid(table.logical + "tab"),
        section_guid=det_guid(table.logical + "section"), view_guid=det_guid(table.logical + "view"),
        form_rows=form_rows, view_cells=view_cells, view_attrs=view_attrs,
    )


def build_optionset(logical: str, display: str, options) -> str:
    opts = "".join(
        f"    <option value=\"{option_value(logical, i)}\" ExternalValue=\"{label}\">\n"
        f"      <labels><label description=\"{label}\" languagecode=\"1033\" /></labels>\n"
        f"      <Descriptions><Description description=\"{label}\" languagecode=\"1033\" /></Descriptions>\n"
        f"    </option>\n"
        for i, (_, label) in enumerate(options)
    )
    return (f"<?xml version=\"1.0\" encoding=\"utf-8\"?>\n"
            f"<optionset Name=\"{logical}\" localizedName=\"{display}\">\n"
            f"  <OptionSetType>picklist</OptionSetType>\n"
            f"  <IsGlobal>1</IsGlobal>\n"
            f"  <IsCustomizable>1</IsCustomizable>\n"
            f"  <IntroducedVersion>1.0.0.0</IntroducedVersion>\n"
            f"  <displaynames>\n"
            f"    <displayname description=\"{display}\" languagecode=\"1033\" />\n"
            f"  </displaynames>\n"
            f"  <Descriptions>\n"
            f"    <Description description=\"{display} choices for the starter template.\" languagecode=\"1033\" />\n"
            f"  </Descriptions>\n"
            f"  <options>\n{opts}  </options>\n"
            f"</optionset>\n")


def main() -> None:
    for table in TABLES:
        d = os.path.join(ROOT, "Entities", table.schema)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "Entity.xml"), "w", encoding="utf-8") as fh:
            fh.write(build_entity(table))
        print("wrote", os.path.relpath(os.path.join(d, "Entity.xml"), ROOT))
    os_dir = os.path.join(ROOT, "OptionSets")
    os.makedirs(os_dir, exist_ok=True)
    for logical, (display, options) in OPTION_SETS.items():
        with open(os.path.join(os_dir, f"{logical}.xml"), "w", encoding="utf-8") as fh:
            fh.write(build_optionset(logical, display, options))
        print("wrote", f"OptionSets/{logical}.xml")


if __name__ == "__main__":
    main()
