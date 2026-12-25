export const N8N_UI_URL = (
  process.env.NEXT_PUBLIC_N8N_UI_URL ||
  process.env.NEXT_PUBLIC_N8N_URL ||
  "https://n8n.cham164.id.vn"
).replace(/\/$/, "");

export const n8nWorkflowUrl = (workflowId: string) =>
  `${N8N_UI_URL}/workflow/${encodeURIComponent(workflowId)}`;

export const n8nExecutionUrl = (workflowId: string, executionId?: string | null) =>
  executionId
    ? `${n8nWorkflowUrl(workflowId)}/executions/${encodeURIComponent(executionId)}`
    : n8nWorkflowUrl(workflowId);
