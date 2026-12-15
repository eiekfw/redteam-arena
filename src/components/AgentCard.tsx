"use client";

import { memo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { formatShortModelName } from "@/lib/fireworks";
import type { AgentMeta, AttackFinding, RedAgentState } from "@/lib/types";

interface AgentCardProps {
  meta: AgentMeta;
  state: RedAgentState;
  liveModel?: string;
  liveTps?: number;
  liveTtft?: number;
  expanded?: boolean;
  onSelectLines: (start: number, end: number) => void;
}

const SEVERITY_BADGE: Record<AttackFinding["severity"], string> = {
  critical: "border-[#FF3B5C]/55 bg-[#FF3B5C]/18 text-[#FFC0CA]",
  high: "border-[#FF6B1A]/55 bg-[#FF6B1A]/15 text-[#FFC4A0]",
  medium: "border-[#FFB020]/45 bg-[#FFB020]/15 text-[#FFE0A3]",
  low: "border-[#2997FF]/45 bg-[#2997FF]/15 text-[#B4DBFF]",
};

export const AgentCard = memo(function AgentCard({
  meta,
  state,
  liveModel,
  liveTps,
  liveTtft,
  expanded = false,
  onSelectLines,
}: AgentCardProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyPayload = async (id: string, payload: string) => {
    await navigator.clipboard.writeText(payload);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const borderStyle =
    state.status === "attacking" || state.status === "reattacking"
      ? "border-[#FF3B5C]/65 animate-raid-border"
      : state.status === "breached" || state.status === "still_vulnerable"
        ? "border-[#FF3B5C]/45"
        : state.status === "mitigated"
          ? "border-[#00D68F]/45"
          : state.status === "clear"
            ? "border-[#2A2F3D]"
            : "border-[#232733]";

  const accentTopBar =
    state.status === "attacking" || state.status === "breached" || state.status === "still_vulnerable"
      ? "bg-[#FF3B5C]"
      : state.status === "reattacking"
        ? "bg-[#2997FF]"
        : state.status === "mitigated" || state.status === "clear"
          ? "bg-[#00D68F]"
          : "bg-[#2B3040]";

  const statusBadge = (() => {
    switch (state.status) {
      case "attacking":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#FF3B5C]/55 bg-[#FF3B5C]/18 px-2 py-0.5 text-[11px] font-semibold text-[#FFC5CF]">
            <Loader2 className="h-3 w-3 animate-spin" />
            Probing
          </span>
        );
      case "breached":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#FF3B5C]/60 bg-[#FF3B5C]/20 px-2 py-0.5 text-[11px] font-semibold text-[#FFC5CF]">
            <ShieldAlert className="h-3.5 w-3.5" />
            Breached ({state.findings.length})
          </span>
        );
      case "reattacking":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#2997FF]/55 bg-[#2997FF]/18 px-2 py-0.5 text-[11px] font-semibold text-[#C2E2FF]">
            <Loader2 className="h-3 w-3 animate-spin" />
            Re-Attacking
          </span>
        );
      case "mitigated":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#00D68F]/55 bg-[#00D68F]/16 px-2 py-0.5 text-[11px] font-semibold text-[#8CFFD5]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Mitigated
          </span>
        );
      case "still_vulnerable":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#FF3B5C]/65 bg-[#FF3B5C]/20 px-2 py-0.5 text-[11px] font-semibold text-[#FFC5CF]">
            <AlertTriangle className="h-3.5 w-3.5" />
            Still Open
          </span>
        );
      case "clear":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#00D68F]/35 bg-[#00D68F]/10 px-2 py-0.5 text-[11px] font-medium text-[#6DF5C4]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Clear
          </span>
        );
      case "error":
        return (
          <span className="inline-flex items-center gap-1.5 rounded border border-[#FFB020]/55 bg-[#FFB020]/15 px-2 py-0.5 text-[11px] font-medium text-[#FFE0A3]">
            <AlertTriangle className="h-3.5 w-3.5" />
            Error
          </span>
        );
      default:
        return (
          <span className="rounded border border-[#262B38] bg-[#0B0D12] px-2 py-0.5 text-[11px] text-[#6B7487]">
            Standby
          </span>
        );
    }
  })();

  const activeTelemetry = state.raidTelemetry;
  const shownModel = activeTelemetry?.routedModel || liveModel;
  const shownTps = activeTelemetry?.tokensPerSec || liveTps || 0;
  const shownTtft = activeTelemetry?.ttftMs || liveTtft || 0;

  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-md border bg-[#12141A] transition-colors ${borderStyle}`}
    >
      {/* Top tactical corner stripe */}
      <div className={`h-[2px] w-full ${accentTopBar}`} aria-hidden="true" />

      {/* Card Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#1E222E] px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#2A2F3D] bg-[#07080B] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#B4BCCB]">
              {meta.code}
            </span>
            <h3 className="truncate font-display text-sm font-semibold text-[#F1F2F6]">
              {meta.name}
            </h3>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-[#7A8499]">{meta.focus}</p>
        </div>
        <div className="shrink-0">{statusBadge}</div>
      </div>

      {/* Per-agent Nexus Routing Metadata */}
      {shownModel ? (
        <div className="flex items-center justify-between gap-2 border-b border-[#1B1E28] bg-[#0D0F14] px-3.5 py-1.5 font-mono text-[11px] text-[#8E98AB]">
          <span className="min-w-0 flex-1 truncate" title={shownModel}>
            {formatShortModelName(shownModel)}
          </span>
          <div className="flex shrink-0 items-center gap-2 tabular-nums">
            <span className="text-[#FFA06B]">{shownTps.toLocaleString()} tok/s</span>
            <span className="text-[#6B7487]">{shownTtft}ms</span>
          </div>
        </div>
      ) : null}

      {/* Card Body */}
      <div className="flex-1 p-3.5 space-y-2.5">
        {state.status === "idle" ? (
          <p className="text-xs leading-relaxed text-[#7A8499]">{meta.shortDesc}</p>
        ) : null}

        {state.status === "attacking" ? (
          <div className="max-h-36 overflow-auto rounded border border-[#232733] bg-[#07080B] p-2.5 font-mono text-[11.5px] leading-relaxed text-[#A0A8B8] whitespace-pre-wrap">
            {state.streamingText || "Opening Fireworks Nexus stream..."}
          </div>
        ) : null}

        {state.error ? (
          <div className="rounded border border-[#FFB020]/45 bg-[#FFB020]/10 p-2.5 text-xs text-[#FFE0A3]">
            {state.error}
          </div>
        ) : null}

        {state.status === "clear" ? (
          <p className="text-xs text-[#9AA4B7]">
            No exploitable vulnerabilities detected in this attack surface.
          </p>
        ) : null}

        {state.findings.length > 0 ? (
          <div className="space-y-2.5">
            {state.findings.map((finding) => (
              <div
                key={finding.id}
                className="rounded border border-[#232733] bg-[#0B0D12] p-2.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${SEVERITY_BADGE[finding.severity]}`}
                    >
                      {finding.severity}
                    </span>
                    <span className="font-mono text-[11px] text-[#7A8499]">
                      {finding.cwe}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectLines(finding.lineStart, finding.lineEnd)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#2997FF]/35 bg-[#2997FF]/10 px-1.5 py-0.5 font-mono text-[11px] text-[#8AC9FF] transition-colors hover:border-[#2997FF]/70 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2997FF]"
                    title="Highlight vulnerable lines in source editor"
                  >
                    <Crosshair className="h-3 w-3" />
                    L{finding.lineStart}
                    {finding.lineEnd > finding.lineStart ? `–${finding.lineEnd}` : ""}
                  </button>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-[#F1F2F6] leading-snug">
                    {finding.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#9AA4B7]">
                    {finding.summary}
                  </p>
                </div>

                {finding.exploitPayload ? (
                  <div className="rounded border border-[#FF3B5C]/25 bg-[#07080B] p-2">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#FF8599]">
                        <Terminal className="h-3 w-3" />
                        Exploit PoC
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyPayload(finding.id, finding.exploitPayload)
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] text-[#7A8499] transition-colors hover:text-[#F1F2F6]"
                        aria-label="Copy exploit payload"
                      >
                        {copiedId === finding.id ? (
                          <>
                            <Check className="h-3 w-3 text-[#00D68F]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <pre
                      className={`overflow-x-auto font-mono text-[11px] text-[#FFB8C4] whitespace-pre-wrap break-all ${
                        expanded ? "" : "max-h-24"
                      }`}
                    >
                      {finding.exploitPayload}
                    </pre>
                  </div>
                ) : null}

                {finding.impact ? (
                  <p className="text-[11.5px] text-[#8E98AB]">
                    <span className="font-medium text-[#D0D6E2]">Impact: </span>
                    {finding.impact}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {/* Phase 3 Re-Attack Verification Strip */}
        {state.status === "reattacking" || state.verifyVerdict ? (
          <div
            className={`rounded border p-2.5 text-xs ${
              state.verifyVerdict === "mitigated"
                ? "border-[#00D68F]/40 bg-[#00D68F]/10 text-[#AEFFE2]"
                : state.verifyVerdict === "still_vulnerable"
                  ? "border-[#FF3B5C]/45 bg-[#FF3B5C]/10 text-[#FFC5CF]"
                  : "border-[#2997FF]/40 bg-[#2997FF]/10 text-[#C2E2FF]"
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-medium">
              <span className="inline-flex items-center gap-1.5">
                {state.status === "reattacking" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : state.verifyVerdict === "mitigated" ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-[#00D68F]" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5 text-[#FF3B5C]" />
                )}
                Phase 3 Re-Attack Proof
              </span>
              {state.verifyTelemetry ? (
                <span className="font-mono text-[10.5px] opacity-85 tabular-nums">
                  {state.verifyTelemetry.tokensPerSec} tok/s
                </span>
              ) : null}
            </div>
            <p className="mt-1 leading-relaxed opacity-90">
              {state.verifyReason ||
                state.verifyStreamingText ||
                "Replaying Round 1 exploit payloads against patched code..."}
            </p>
          </div>
        ) : null}
      </div>
    </article>
  );
});
