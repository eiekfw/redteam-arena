export type AgentId = "injection" | "auth" | "logic" | "boundary";

export type Severity = "critical" | "high" | "medium" | "low" | "clear";

export type ArenaPhase = "idle" | "raid" | "patch" | "verify" | "complete" | "error";

export interface AgentMeta {
  id: AgentId;
  code: string;
  name: string;
  focus: string;
  shortDesc: string;
}

export interface AgentTelemetry {
  requestedModel: string;
  routedModel: string;
  ttftMs: number;
  elapsedMs: number;
  promptTokens: number;
  completionTokens: number;
  tokensPerSec: number;
}

export interface AttackFinding {
  id: string;
  agentId: AgentId;
  title: string;
  severity: Exclude<Severity, "clear">;
  cwe: string;
  lineStart: number;
  lineEnd: number;
  summary: string;
  exploitPayload: string;
  impact: string;
}

export type RedAgentStatus =
  | "idle"
  | "attacking"
  | "breached"
  | "clear"
  | "reattacking"
  | "mitigated"
  | "still_vulnerable"
  | "error";

export interface RedAgentState {
  agentId: AgentId;
  status: RedAgentStatus;
  streamingText: string;
  findings: AttackFinding[];
  raidTelemetry: AgentTelemetry | null;
  verifyStreamingText: string;
  verifyVerdict: "mitigated" | "still_vulnerable" | null;
  verifyReason: string;
  verifyTelemetry: AgentTelemetry | null;
  error?: string;
}

export type BluePatchStatus = "idle" | "patching" | "ready" | "error";

export interface BluePatchState {
  status: BluePatchStatus;
  streamingText: string;
  summary: string;
  securityChanges: string[];
  patchedCode: string;
  regressionTests: string;
  telemetry: AgentTelemetry | null;
  error?: string;
}

export interface ArenaSummaryMetrics {
  mode: "live" | "demo";
  totalElapsedMs: number;
  totalTurns: number;
  totalTokens: number;
  aggregateTokPerSec: number;
  peakAgentTokPerSec: number;
  avgTtftMs: number;
  estimatedBaselineMs: number;
  speedupFactor: number;
  routedModels: string[];
  breachesFound: number;
  breachesMitigated: number;
}

export interface CodePreset {
  id: string;
  title: string;
  filename: string;
  language: string;
  stackLabel: string;
  description: string;
  code: string;
}

export type ArenaSseEvent =
  | {
      type: "session_start";
      mode: "live" | "demo";
      requestedModel: string;
      startedAt: number;
    }
  | {
      type: "phase_change";
      phase: ArenaPhase;
    }
  | {
      type: "agent_start";
      agentId: AgentId;
      stage: "raid" | "verify";
    }
  | {
      type: "agent_delta";
      agentId: AgentId;
      stage: "raid" | "verify";
      chunk: string;
      routedModel?: string;
      ttftMs?: number;
      elapsedMs: number;
      approxTokens: number;
      tokensPerSec: number;
    }
  | {
      type: "agent_raid_complete";
      agentId: AgentId;
      findings: AttackFinding[];
      telemetry: AgentTelemetry;
    }
  | {
      type: "agent_verify_complete";
      agentId: AgentId;
      verdict: "mitigated" | "still_vulnerable";
      reason: string;
      telemetry: AgentTelemetry;
    }
  | {
      type: "agent_error";
      agentId: AgentId;
      stage: "raid" | "verify";
      message: string;
    }
  | {
      type: "patch_start";
    }
  | {
      type: "patch_delta";
      chunk: string;
      routedModel?: string;
      ttftMs?: number;
      elapsedMs: number;
      approxTokens: number;
      tokensPerSec: number;
    }
  | {
      type: "patch_complete";
      summary: string;
      securityChanges: string[];
      patchedCode: string;
      regressionTests: string;
      telemetry: AgentTelemetry;
    }
  | {
      type: "arena_complete";
      metrics: ArenaSummaryMetrics;
    }
  | {
      type: "arena_error";
      message: string;
      code?: "MISSING_API_KEY" | "UPSTREAM_ERROR" | "BAD_REQUEST";
    };
