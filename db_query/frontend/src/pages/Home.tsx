/** Main page with integrated database management and query interface. */

import React, { useState, useEffect } from "react";
import {
  Card,
  Spin,
  Button,
  Input,
  Space,
  Table,
  message,
  Row,
  Col,
  Typography,
  Empty,
  Tabs,
  Modal,
} from "antd";
import {
  PlayCircleOutlined,
  SearchOutlined,
  DatabaseOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  RobotOutlined,
} from "@ant-design/icons";
import { apiClient } from "../services/api";
import { DatabaseMetadata, TableMetadata } from "../types/metadata";
import { MetadataTree } from "../components/MetadataTree";
import { SqlEditor } from "../components/SqlEditor";
import { DatabaseSidebar } from "../components/DatabaseSidebar";
import { NaturalLanguageInput } from "../components/NaturalLanguageInput";
import {
  AiAssistantDialog,
  AssistantMessage,
} from "../components/AiAssistantDialog";
import {
  COLUMN_MAP,
  formatCellValue,
  getLocalizedColumnName,
  getLocalizedRow,
} from "../utils/formatters";

const { Title, Text } = Typography;
type ExportFormat = "csv" | "json";

interface QueryResult {
  columns: Array<{ name: string; dataType: string }>;
  rows: Array<Record<string, any>>;
  rowCount: number;
  executionTimeMs: number;
  sql: string;
}

interface ExecuteQueryOutcome {
  result: QueryResult | null;
  errorMessage?: string;
}

const ASSISTANT_RESULT_PREVIEW_LIMIT = 10;
const SQL_REPAIRABLE_ERROR_PATTERN =
  /Unknown table|Unknown column|doesn't exist|SQL validation error|SQL parse error|Error tokenizing|Missing `|ParseError|syntax error|1064|1054|1109/i;

export const Home: React.FC = () => {
  const createMessageId = () =>
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const buildAssistantGreeting = (databaseName: string | null): AssistantMessage => ({
    id: createMessageId(),
    role: "assistant",
    content: databaseName
      ? `已连接数据库 ${databaseName}。\n你可以直接问我业务问题，比如“张三昨天上了哪些课程？”。我会先帮你生成 SQL，再支持执行查询和导出结果。`
      : "请先在左侧选择一个数据库，然后我就可以帮你生成 SQL、执行查询并导出结果。",
  });

  const [selectedDatabase, setSelectedDatabase] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<DatabaseMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [sql, setSql] = useState("SELECT * FROM ");
  const [executing, setExecuting] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [activeTab, setActiveTab] = useState<"manual" | "natural">("manual");
  const [generatingSql, setGeneratingSql] = useState(false);
  const [nlError, setNlError] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([
    buildAssistantGreeting(null),
  ]);

  useEffect(() => {
    if (selectedDatabase) {
      loadMetadata();
    }
  }, [selectedDatabase]);

  useEffect(() => {
    setAssistantMessages([buildAssistantGreeting(selectedDatabase)]);
  }, [selectedDatabase]);

  const appendAssistantMessage = (
    nextMessage: Omit<AssistantMessage, "id">
  ) => {
    setAssistantMessages((previous) => [
      ...previous,
      { ...nextMessage, id: createMessageId() },
    ]);
  };

  const loadMetadata = async () => {
    if (!selectedDatabase) return;

    setLoading(true);
    try {
      const response = await apiClient.get<DatabaseMetadata>(
        `/api/v1/dbs/${selectedDatabase}`
      );
      setMetadata(response.data);
    } catch (error) {
      console.error("Failed to load metadata:", error);
      message.error("Failed to load database metadata");
    } finally {
      setLoading(false);
    }
  };

  const downloadFile = (
    content: string,
    mimeType: string,
    extension: ExportFormat
  ) => {
    if (!selectedDatabase) return;

    const blob = new Blob([content], { type: mimeType });
    const link = document.createElement("a");
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
    link.href = URL.createObjectURL(blob);
    link.download = `${selectedDatabase}_${timestamp}.${extension}`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const exportResultToCSV = (result: QueryResult) => {
    const headers = result.columns.map((col) => col.name);
    const localizedHeaders = headers.map((header) => getLocalizedColumnName(header));
    const csvRows = [localizedHeaders.join(",")];

    result.rows.forEach((row) => {
      const values = headers.map((header) => {
        const value = formatCellValue(header, row[header]);
        if (value === null || value === undefined) return "";

        const stringValue = String(value);
        if (
          stringValue.includes(",") ||
          stringValue.includes('"') ||
          stringValue.includes("\n")
        ) {
          return `"${stringValue.replace(/"/g, '""')}"`;
        }
        return stringValue;
      });
      csvRows.push(values.join(","));
    });

    downloadFile(csvRows.join("\n"), "text/csv;charset=utf-8;", "csv");
    message.success(`Exported ${result.rowCount} rows to CSV`);
  };

  const exportResultToJSON = (result: QueryResult) => {
    downloadFile(
      JSON.stringify(result.rows.map((row) => getLocalizedRow(row)), null, 2),
      "application/json;charset=utf-8;",
      "json"
    );
    message.success(`Exported ${result.rowCount} rows to JSON`);
  };

  const exportResult = (result: QueryResult, format: ExportFormat) => {
    if (format === "csv") {
      exportResultToCSV(result);
      return;
    }

    exportResultToJSON(result);
  };

  const confirmExportAfterQuery = (result: QueryResult, format: ExportFormat) => {
    if (result.rows.length === 0) {
      message.warning("Query succeeded, but there is no data to export");
      return;
    }

    if (result.rows.length > 10000) {
      Modal.confirm({
        title: "Large Dataset Warning",
        icon: <ExclamationCircleOutlined />,
        content: `You are about to export ${result.rowCount.toLocaleString()} rows. This may take a while and consume memory. Continue?`,
        onOk: () => exportResult(result, format),
      });
      return;
    }

    exportResult(result, format);
  };

  const executeQuery = async (
    nextSql: string,
    exportFormat?: ExportFormat,
    source: "manual" | "assistant" = "manual",
    options?: {
      resultPreviewLimit?: number;
      suppressAssistantErrorMessage?: boolean;
    }
  ): Promise<ExecuteQueryOutcome> => {
    if (!selectedDatabase || !nextSql.trim()) {
      message.warning("Please enter a SQL query");
      return { result: null, errorMessage: "Please enter a SQL query" };
    }

    setExecuting(true);
    try {
      const response = await apiClient.post<QueryResult>(
        `/api/v1/dbs/${selectedDatabase}/query`,
        { sql: nextSql.trim() }
      );
      const result = response.data;
      setSql(nextSql.trim());
      setQueryResult(result);
      message.success(
        `Query executed - ${result.rowCount} rows in ${result.executionTimeMs}ms`
      );

      if (source === "assistant") {
        const previewRows = result.rows.slice(
          0,
          options?.resultPreviewLimit ?? ASSISTANT_RESULT_PREVIEW_LIMIT
        );
        appendAssistantMessage({
          role: "assistant",
          content:
            result.rowCount > 0
              ? `我已经直接帮你查到了结果，共返回 ${result.rowCount} 条记录，耗时 ${result.executionTimeMs}ms。需要我把这次结果导出为 CSV 还是 JSON 吗？`
              : "查询已完成，但这次没有查到符合条件的数据。你可以点击上面的「APPLY SQL」到编辑器里检查一下大模型生成的查询条件是否有偏差。",
          canExport: result.rowCount > 0,
          sql: nextSql.trim(),
          result:
            result.rowCount > 0
              ? {
                  columns: result.columns,
                  rows: previewRows,
                  rowCount: result.rowCount,
                  executionTimeMs: result.executionTimeMs,
                }
              : undefined,
        });
      }

      if (exportFormat) {
        confirmExportAfterQuery(result, exportFormat);
      }

      return { result };
    } catch (error: any) {
      const errorMsg = error.response?.data?.detail || "Query execution failed";
      message.error(errorMsg);
      setQueryResult(null);
      if (source === "assistant" && !options?.suppressAssistantErrorMessage) {
        appendAssistantMessage({
          role: "assistant",
          content: `执行查询失败：${errorMsg}`,
        });
      }
      return { result: null, errorMessage: errorMsg };
    } finally {
      setExecuting(false);
    }
  };

  const handleExecuteQuery = async () => {
    await executeQuery(sql);
  };

  const handleTableClick = (table: TableMetadata) => {
    setSql(`SELECT * FROM ${table.schemaName}.${table.name} LIMIT 100`);
  };

  const handleRefreshMetadata = async () => {
    if (!selectedDatabase) return;
    try {
      await apiClient.post(`/api/v1/dbs/${selectedDatabase}/refresh`);
      message.success("Metadata refreshed");
      loadMetadata();
    } catch (error: any) {
      message.error("Failed to refresh metadata");
    }
  };

  const handleGenerateSQL = async (
    prompt: string,
    source: "panel" | "assistant" = "panel"
  ): Promise<{ sql: string; explanation: string } | null> => {
    if (!selectedDatabase) return null;

    setGeneratingSql(true);
    setNlError(null);
    try {
      const response = await apiClient.post<{ sql: string; explanation: string }>(
        `/api/v1/dbs/${selectedDatabase}/query/natural`,
        { prompt }
      );
      setSql(response.data.sql);
      setActiveTab("manual"); // Switch to manual tab to show generated SQL
      message.success("SQL generated successfully! You can now edit and execute it.");

      if (source === "assistant") {
        appendAssistantMessage({
          role: "assistant",
          content: `我先根据你的问题生成了 SQL，并继续自动执行查询。`,
          sql: response.data.sql,
        });
      }

      return response.data;
    } catch (error: any) {
      const errorMsg = error.response?.data?.detail || "Failed to generate SQL";
      setNlError(errorMsg);
      message.error(errorMsg);
      if (source === "assistant") {
        appendAssistantMessage({
          role: "assistant",
          content: `生成 SQL 失败：${errorMsg}`,
        });
      }
      return null;
    } finally {
      setGeneratingSql(false);
    }
  };

  const handleRepairSQL = async (
    prompt: string,
    failedSql: string,
    errorMessage: string
  ): Promise<{ sql: string; explanation: string } | null> => {
    if (!selectedDatabase) return null;

    setGeneratingSql(true);
    try {
      const response = await apiClient.post<{ sql: string; explanation: string }>(
        `/api/v1/dbs/${selectedDatabase}/query/natural/repair`,
        {
          prompt,
          failedSql,
          errorMessage,
        }
      );

      appendAssistantMessage({
        role: "assistant",
        content: "我发现第一次生成的 SQL 有问题，已经根据报错自动修正并重新执行。",
        sql: response.data.sql,
      });

      return response.data;
    } catch (error: any) {
      const repairError =
        error.response?.data?.detail || "Failed to repair generated SQL";
      appendAssistantMessage({
        role: "assistant",
        content: `我尝试自动修正 SQL，但还是失败了：${repairError}`,
      });
      return null;
    } finally {
      setGeneratingSql(false);
    }
  };

  const handleAssistantPrompt = async (prompt: string) => {
    appendAssistantMessage({
      role: "user",
      content: prompt,
    });
    const generated = await handleGenerateSQL(prompt, "assistant");

    if (!generated?.sql) {
      return;
    }

    setActiveTab("manual");
    const firstAttempt = await executeQuery(generated.sql, undefined, "assistant", {
      resultPreviewLimit: ASSISTANT_RESULT_PREVIEW_LIMIT,
      suppressAssistantErrorMessage: true,
    });

    if (firstAttempt.result || !firstAttempt.errorMessage) {
      return;
    }

    if (!SQL_REPAIRABLE_ERROR_PATTERN.test(firstAttempt.errorMessage)) {
      return;
    }

    const repaired = await handleRepairSQL(
      prompt,
      generated.sql,
      firstAttempt.errorMessage
    );

    if (!repaired?.sql) {
      return;
    }

    setActiveTab("manual");
    await executeQuery(repaired.sql, undefined, "assistant", {
      resultPreviewLimit: ASSISTANT_RESULT_PREVIEW_LIMIT,
    });
  };

  const handleAssistantApplySql = (nextSql: string) => {
    setSql(nextSql);
    setActiveTab("manual");
    message.success("SQL 已同步到编辑器");
  };

  const handleExportCSV = () => {
    if (!queryResult || queryResult.rows.length === 0) {
      message.warning("No data to export");
      return;
    }

    // Warn if result is large
    if (queryResult.rows.length > 10000) {
      Modal.confirm({
        title: "Large Dataset Warning",
        icon: <ExclamationCircleOutlined />,
        content: `You are about to export ${queryResult.rowCount.toLocaleString()} rows. This may take a while and consume memory. Continue?`,
        onOk: () => exportResultToCSV(queryResult),
      });
    } else {
      exportResultToCSV(queryResult);
    }
  };

  const handleExportJSON = () => {
    if (!queryResult || queryResult.rows.length === 0) {
      message.warning("No data to export");
      return;
    }

    // Warn if result is large
    if (queryResult.rows.length > 10000) {
      Modal.confirm({
        title: "Large Dataset Warning",
        icon: <ExclamationCircleOutlined />,
        content: `You are about to export ${queryResult.rowCount.toLocaleString()} rows. This may take a while and consume memory. Continue?`,
        onOk: () => exportResultToJSON(queryResult),
      });
    } else {
      exportResultToJSON(queryResult);
    }
  };

  const tableColumns =
    queryResult?.columns.map((col) => ({
      title: COLUMN_MAP[col.name] || col.name,
      dataIndex: col.name,
      key: col.name,
      ellipsis: true,
      render: (text: any) => formatCellValue(col.name, text),
    })) || [];

  // No database selected state
  if (!selectedDatabase) {
    return (
      <div style={{ display: "flex", height: "100vh" }}>
        <DatabaseSidebar
          selectedDatabase={selectedDatabase}
          onSelectDatabase={setSelectedDatabase}
        />
        <div
          style={{
            marginLeft: 280,
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#F4EFEA",
          }}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Space direction="vertical" size={16}>
                <Title level={3} style={{ textTransform: "uppercase" }}>
                  NO DATABASE SELECTED
                </Title>
                <Text type="secondary" style={{ fontSize: 15 }}>
                  Add a database from the sidebar to get started
                </Text>
              </Space>
            }
          />
          <Button
            type="primary"
            icon={<RobotOutlined />}
            onClick={() => setAssistantOpen(true)}
            size="large"
            style={{
              position: "fixed",
              right: 24,
              bottom: 24,
              height: 48,
              fontWeight: 700,
            }}
          >
            AI ASSISTANT
          </Button>
          <AiAssistantDialog
            open={assistantOpen}
            databaseName={selectedDatabase}
            messages={assistantMessages}
            loading={generatingSql || executing}
            onClose={() => setAssistantOpen(false)}
            onSendPrompt={handleAssistantPrompt}
            onApplySql={handleAssistantApplySql}
            onExport={(format) =>
              format === "csv" ? handleExportCSV() : handleExportJSON()
            }
          />
        </div>
      </div>
    );
  }

  // Loading state
  if (loading) {
    return (
      <div style={{ display: "flex", height: "100vh" }}>
        <DatabaseSidebar
          selectedDatabase={selectedDatabase}
          onSelectDatabase={setSelectedDatabase}
        />
        <div
          style={{
            marginLeft: 280,
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#F4EFEA",
          }}
        >
          <Spin size="large" />
        </div>
      </div>
    );
  }

  if (!metadata) {
    return null;
  }

  return (
    <div style={{ display: "flex", height: "100vh", background: "#F4EFEA" }}>
      {/* Database List Sidebar */}
      <DatabaseSidebar
        selectedDatabase={selectedDatabase}
        onSelectDatabase={setSelectedDatabase}
      />

      {/* Schema Sidebar - Full Height */}
      <div
        style={{
          width: 340,
          height: "100vh",
          background: "#FFFFFF",
          borderTop: "3px solid #000000",
          borderRight: "2px solid #000000",
          display: "flex",
          flexDirection: "column",
          position: "fixed",
          left: 280,
          top: 0,
        }}
      >
        {/* Database Name Top Bar - Sunbeam Yellow */}
        <div
          style={{
            padding: "16px 20px",
            background: "#FFDE00",
            borderBottom: "2px solid #000000",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 60,
          }}
        >
          <Space>
            <DatabaseOutlined style={{ fontSize: 20, fontWeight: 700 }} />
            <Title
              level={4}
              style={{
                margin: 0,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              {selectedDatabase}
            </Title>
          </Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={handleRefreshMetadata}
            style={{ borderWidth: 2, fontWeight: 700 }}
          >
            REFRESH
          </Button>
        </div>

        {/* Search Bar */}
        <div style={{ padding: "12px 16px", borderBottom: "1px solid #E4D6C3" }}>
          <Input
            placeholder="Search tables, columns..."
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            size="middle"
          />
        </div>

        {/* Schema Tree - Fills Remaining Height */}
        <div style={{ flex: 1, overflow: "auto", padding: "16px" }}>
          <MetadataTree
            metadata={metadata}
            searchText={searchText}
            onTableClick={handleTableClick}
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div
        style={{
          marginLeft: 620,
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          padding: "24px",
          height: "100vh",
        }}
      >
        <Button
          type="primary"
          icon={<RobotOutlined />}
          onClick={() => setAssistantOpen(true)}
          size="large"
          style={{
            position: "fixed",
            right: 24,
            bottom: 24,
            zIndex: 1000,
            height: 48,
            fontWeight: 700,
          }}
        >
          AI ASSISTANT
        </Button>

        {/* Compact Metrics Row */}
        <Row gutter={12} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <div
              style={{
                padding: "12px",
                textAlign: "center",
                border: "2px solid #000000",
                borderRadius: 2,
                background: "#FFFFFF",
              }}
            >
              <Text
                type="secondary"
                style={{
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                TABLES
              </Text>
              <Text style={{ fontSize: 24, fontWeight: 700 }}>
                {metadata.tables.length}
              </Text>
            </div>
          </Col>
          <Col span={6}>
            <div
              style={{
                padding: "12px",
                textAlign: "center",
                border: "2px solid #000000",
                borderRadius: 2,
                background: "#FFFFFF",
              }}
            >
              <Text
                type="secondary"
                style={{
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                VIEWS
              </Text>
              <Text style={{ fontSize: 24, fontWeight: 700 }}>
                {metadata.views.length}
              </Text>
            </div>
          </Col>
          <Col span={6}>
            <div
              style={{
                padding: "12px",
                textAlign: "center",
                border: "2px solid #000000",
                borderRadius: 2,
                background: "#FFFFFF",
              }}
            >
              <Text
                type="secondary"
                style={{
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                ROWS
              </Text>
              <Text
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: queryResult ? "#16AA98" : "#A1A1A1",
                }}
              >
                {queryResult?.rowCount || 0}
              </Text>
            </div>
          </Col>
          <Col span={6}>
            <div
              style={{
                padding: "12px",
                textAlign: "center",
                border: "2px solid #000000",
                borderRadius: 2,
                background: "#FFFFFF",
              }}
            >
              <Text
                type="secondary"
                style={{
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                TIME
              </Text>
              <Text
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: queryResult ? "#16AA98" : "#A1A1A1",
                }}
              >
                {queryResult ? `${queryResult.executionTimeMs}ms` : "-"}
              </Text>
            </div>
          </Col>
        </Row>

        {/* Query Editor with Tabs */}
        <Card
          title={
            <Text
              strong
              style={{
                fontSize: 13,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              QUERY EDITOR
            </Text>
          }
          extra={
            activeTab === "manual" ? (
              <Space size={8}>
                <Button
                  type="primary"
                  icon={<PlayCircleOutlined />}
                  onClick={handleExecuteQuery}
                  loading={executing}
                  size="large"
                  style={{
                    height: 40,
                    paddingLeft: 20,
                    paddingRight: 20,
                    fontWeight: 700,
                  }}
                >
                  EXECUTE
                </Button>
                <Button
                  onClick={() => executeQuery(sql, "csv")}
                  loading={executing}
                  size="large"
                  style={{ height: 40, fontWeight: 700 }}
                >
                  EXECUTE + CSV
                </Button>
                <Button
                  onClick={() => executeQuery(sql, "json")}
                  loading={executing}
                  size="large"
                  style={{ height: 40, fontWeight: 700 }}
                >
                  EXECUTE + JSON
                </Button>
              </Space>
            ) : null
          }
          style={{ borderWidth: 2, borderColor: "#000000", marginBottom: 16 }}
        >
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as "manual" | "natural")}
            items={[
              {
                key: "manual",
                label: (
                  <Text
                    strong
                    style={{
                      fontSize: 12,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}
                  >
                    MANUAL SQL
                  </Text>
                ),
                children: (
                  <SqlEditor
                    value={sql}
                    onChange={(value) => setSql(value || "")}
                    height="180px"
                  />
                ),
              },
              {
                key: "natural",
                label: (
                  <Text
                    strong
                    style={{
                      fontSize: 12,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}
                  >
                    NATURAL LANGUAGE
                  </Text>
                ),
                children: (
                  <div style={{ padding: "12px 0" }}>
                    <NaturalLanguageInput
                      onGenerateSQL={(prompt) => handleGenerateSQL(prompt, "panel")}
                      loading={generatingSql}
                      error={nlError}
                    />
                  </div>
                ),
              },
            ]}
            style={{
              marginTop: -16,
            }}
          />
        </Card>

        {/* Query Results */}
        {queryResult && (
          <Card
            title={
              <Space>
                <Text
                  strong
                  style={{
                    fontSize: 13,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  RESULTS
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  • {queryResult.rowCount} rows •{" "}
                  {queryResult.executionTimeMs}ms
                </Text>
              </Space>
            }
            extra={
              <Space size={8}>
                <Button
                  size="small"
                  onClick={handleExportCSV}
                  style={{ fontSize: 12, fontWeight: 700 }}
                >
                  EXPORT CSV
                </Button>
                <Button
                  size="small"
                  onClick={handleExportJSON}
                  style={{ fontSize: 12, fontWeight: 700 }}
                >
                  EXPORT JSON
                </Button>
              </Space>
            }
            style={{ borderWidth: 2, borderColor: "#000000" }}
          >
            <Table
              columns={tableColumns}
              dataSource={queryResult.rows}
              rowKey={(_record, index) => index?.toString() || "0"}
              pagination={{
                pageSize: 50,
                showSizeChanger: true,
                showTotal: (total) => `Total ${total} rows`,
                pageSizeOptions: [10, 20, 50, 100],
              }}
              scroll={{ x: "max-content", y: "calc(100vh - 520px)" }}
              size="middle"
              bordered
            />
          </Card>
        )}

        <AiAssistantDialog
          open={assistantOpen}
          databaseName={selectedDatabase}
          messages={assistantMessages}
          loading={generatingSql || executing}
          onClose={() => setAssistantOpen(false)}
          onSendPrompt={handleAssistantPrompt}
          onApplySql={handleAssistantApplySql}
          onExport={(format) =>
            format === "csv" ? handleExportCSV() : handleExportJSON()
          }
        />
      </div>
    </div>
  );
};
