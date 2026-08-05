import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  Divider,
  Empty,
  Input,
  Modal,
  Space,
  Table,
  Typography,
  Spin,
} from "antd";
import {
  MessageOutlined,
  RobotOutlined,
  SendOutlined,
} from "@ant-design/icons";
import { COLUMN_MAP, formatCellValue } from "../utils/formatters";

const { Paragraph, Text } = Typography;
const { TextArea } = Input;

export interface AssistantMessage {
  id: string;
  role: "assistant" | "user";
  content: string;
  sql?: string;
  canExport?: boolean;
  result?: {
    columns: Array<{ name: string; dataType: string }>;
    rows: Array<Record<string, any>>;
    rowCount: number;
    executionTimeMs: number;
  };
}

interface AiAssistantDialogProps {
  open: boolean;
  databaseName: string | null;
  messages: AssistantMessage[];
  loading?: boolean;
  onClose: () => void;
  onSendPrompt: (prompt: string) => Promise<void> | void;
  onApplySql: (sql: string) => void;
  onExport: (format: "csv" | "json") => void;
}

export const AiAssistantDialog: React.FC<AiAssistantDialogProps> = ({
  open,
  databaseName,
  messages,
  loading = false,
  onClose,
  onSendPrompt,
  onApplySql,
  onExport,
}) => {
  const [prompt, setPrompt] = useState("");
  const messageContainerRef = useRef<HTMLDivElement | null>(null);

  const placeholder = useMemo(() => {
    if (!databaseName) {
      return "请先在左侧选择数据库，然后再向 AI 助手提问";
    }

    return "例如：张三昨天上了哪些课程？";
  }, [databaseName]);

  const handleSubmit = async () => {
    const nextPrompt = prompt.trim();
    if (!nextPrompt || loading || !databaseName) {
      return;
    }

    setPrompt("");
    await onSendPrompt(nextPrompt);
  };

  const handleKeyDown = async (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      await handleSubmit();
    }
  };

  useEffect(() => {
    if (!open || !messageContainerRef.current) {
      return;
    }

    messageContainerRef.current.scrollTo({
      top: messageContainerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading, open]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      title={
        <Space size={8}>
          <RobotOutlined />
          <span>AI ASSISTANT</span>
          {databaseName ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {databaseName}
            </Text>
          ) : null}
        </Space>
      }
      width={720}
      styles={{
        body: {
          paddingTop: 16,
        },
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
          minHeight: 520,
        }}
      >
        <div
          ref={messageContainerRef}
          style={{
            flex: 1,
            minHeight: 360,
            maxHeight: 360,
            overflowY: "auto",
            padding: 12,
            border: "2px solid #000000",
            borderRadius: 4,
            background: "#FAF7F2",
          }}
        >
          {messages.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="还没有对话，试着问一句业务问题"
            />
          ) : (
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              {messages.map((item) => {
                const isAssistant = item.role === "assistant";

                return (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: isAssistant ? "flex-start" : "flex-end",
                    }}
                  >
                    <div
                      style={{
                        maxWidth: "90%",
                        border: "2px solid #000000",
                        borderRadius: 4,
                        padding: 12,
                        background: isAssistant ? "#FFDE00" : "#FFFFFF",
                      }}
                    >
                      <Space
                        size={8}
                        style={{ marginBottom: 8, fontWeight: 700, fontSize: 12 }}
                      >
                        {isAssistant ? <RobotOutlined /> : <MessageOutlined />}
                        <span>{isAssistant ? "AI ASSISTANT" : "YOU"}</span>
                      </Space>

                      <Paragraph style={{ marginBottom: item.sql ? 12 : 0, whiteSpace: "pre-wrap" }}>
                        {item.content}
                      </Paragraph>

                      {item.sql ? (
                        <>
                          <pre
                            style={{
                              margin: 0,
                              padding: 12,
                              overflowX: "auto",
                              background: "#1F1F1F",
                              color: "#F5F5F5",
                              borderRadius: 4,
                              fontSize: 13,
                              lineHeight: 1.5,
                            }}
                          >
                            {item.sql}
                          </pre>
                          <Space size={8} style={{ marginTop: 12, flexWrap: "wrap" }}>
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => onApplySql(item.sql!)}
                            >
                              APPLY SQL
                            </Button>
                          </Space>
                        </>
                      ) : null}

                      {item.result ? (
                        <div style={{ marginTop: 12 }}>
                          <div
                            style={{
                              border: "2px solid #000000",
                              borderRadius: 4,
                              background: "#FFFFFF",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                padding: "10px 12px",
                                background: "#E8FFF6",
                                borderBottom: "2px solid #000000",
                              }}
                            >
                              <Space
                                direction="vertical"
                                size={6}
                                style={{ width: "100%" }}
                              >
                                <Space
                                  size={8}
                                  wrap
                                  style={{ justifyContent: "space-between", width: "100%" }}
                                >
                                  <Space size={8} wrap>
                                    <Badge status="success" text="已自动完成查询" />
                                    <Text strong style={{ fontSize: 12 }}>
                                      结果数据已返回
                                    </Text>
                                  </Space>
                                  <Text type="secondary" style={{ fontSize: 12 }}>
                                    耗时 {item.result.executionTimeMs}ms
                                  </Text>
                                </Space>
                                <Space size={12} wrap>
                                  <div>
                                    <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                                      共返回
                                    </Text>
                                    <Text strong style={{ fontSize: 18 }}>
                                      {item.result.rowCount}
                                    </Text>
                                    <Text type="secondary" style={{ fontSize: 12, marginLeft: 4 }}>
                                      条
                                    </Text>
                                  </div>
                                  <div>
                                    <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                                      当前预览
                                    </Text>
                                    <Text strong style={{ fontSize: 18 }}>
                                      {item.result.rows.length}
                                    </Text>
                                    <Text type="secondary" style={{ fontSize: 12, marginLeft: 4 }}>
                                      条
                                    </Text>
                                  </div>
                                </Space>
                              </Space>
                            </div>

                            <div style={{ padding: 12 }}>
                              <Text
                                type="secondary"
                                style={{ display: "block", marginBottom: 8, fontSize: 12 }}
                              >
                                已为你预览前 {item.result.rows.length} 条数据，完整结果可在主结果区查看。
                              </Text>
                              <Divider style={{ margin: "8px 0 12px" }} />
                              <Table
                                size="small"
                                bordered
                                pagination={false}
                                scroll={{ x: "max-content" }}
                                rowKey={(_record, index) => index?.toString() || "0"}
                                columns={item.result.columns.map((column) => ({
                                  title: COLUMN_MAP[column.name] || column.name,
                                  dataIndex: column.name,
                                  key: column.name,
                                  ellipsis: true,
                                  render: (text: any) => formatCellValue(column.name, text),
                                }))}
                                dataSource={item.result.rows}
                              />
                            </div>
                          </div>
                        </div>
                      ) : null}

                      {item.canExport ? (
                        <div
                          style={{
                            marginTop: 12,
                            padding: 12,
                            border: "2px dashed #000000",
                            borderRadius: 4,
                            background: "#FFFBE6",
                          }}
                        >
                          <Text strong style={{ display: "block", marginBottom: 6, fontSize: 12 }}>
                            需要我继续导出这次查询结果吗？
                          </Text>
                          <Text type="secondary" style={{ display: "block", marginBottom: 10, fontSize: 12 }}>
                            你可以直接选择导出为 CSV 或 JSON。
                          </Text>
                          <Space size={8} style={{ flexWrap: "wrap" }}>
                            <Button size="small" type="primary" onClick={() => onExport("csv")}>
                              导出 CSV
                            </Button>
                            <Button size="small" onClick={() => onExport("json")}>
                              导出 JSON
                            </Button>
                          </Space>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              
              {loading && (
                <div style={{ display: "flex", justifyContent: "flex-start" }}>
                  <div
                    style={{
                      maxWidth: "90%",
                      border: "2px solid #000000",
                      borderRadius: 4,
                      padding: 12,
                      background: "#FFFFFF",
                    }}
                  >
                    <Space
                      size={8}
                      style={{ marginBottom: 8, fontWeight: 700, fontSize: 12 }}
                    >
                      <RobotOutlined />
                      <span>AI ASSISTANT</span>
                    </Space>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Spin size="small" />
                      <Text>正在自动执行查询...</Text>
                    </div>
                  </div>
                </div>
              )}
            </Space>
          )}
        </div>

        <div
          style={{
            border: "2px solid #000000",
            borderRadius: 4,
            padding: 12,
            background: "#FFFFFF",
          }}
        >
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Text strong style={{ textTransform: "uppercase", fontSize: 12 }}>
              Ask about your data
            </Text>
            <TextArea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={4}
              placeholder={placeholder}
              disabled={!databaseName || loading}
              style={{ borderWidth: 2, borderRadius: 2 }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                支持中文提问，按 Ctrl/Cmd + Enter 发送
              </Text>
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={handleSubmit}
                loading={loading}
                disabled={!databaseName || !prompt.trim() || loading}
              >
                SEND
              </Button>
            </div>
          </Space>
        </div>
      </div>
    </Modal>
  );
};
