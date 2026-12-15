"use client";

import { memo, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Flame,
  MessageSquareCode,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { RED_AGENTS } from "@/lib/agents";
import { formatShortModelName } from "@/lib/fireworks";
import type {
  AgentId,
  ArenaPhase,
  ArenaSummaryMetrics,
  BluePatchState,
  RedAgentState,
} from "@/lib/types";

export type UnitFilter = "all" | AgentId | "blue";

interface ArenaScoreboardProps {
  phase: ArenaPhase;
  mode: "live" | "demo";
  requestedModel: string;
  agents: Record<AgentId, RedAgentState>;
  bluePatch: BluePatchState;
  liveElapsedMs: number;
  liveTotalTokens: number;
  liveTokPerSec: number;
  liveTtftMs: number;
  routedModels: string[];
  summary: ArenaSummaryMetrics | null;
  activeUnit: UnitFilter;
  onSelectUnit: (unit: UnitFilter) => void;
  copiedPrReview: boolean;
  onCopyPrReview: () => void;
  onExportReport: () => void;
}

const PIPELINE_STEPS: { id: ArenaPhase; num: string; label: string }[] = [
  { id: "raid", num: "01", label: "Parallel Raid" },
  { id: "patch", num: "02", label: "Self-Heal" },
  { id: "verify", num: "03", label: "Re-Attack" },
];

function getStepState(
  current: ArenaPhase,
  stepId: ArenaPhase
): "done" | "active" | "pending" {
  const order: ArenaPhase[] = ["idle", "raid", "patch", "verify", "complete"];
  const currentIdx = order.indexOf(current);
  const stepIdx = order.indexOf(stepId);
  if (current === "complete") return "done";
  if (currentIdx === -1 || current === "idle") return "pending";
  if (currentIdx > stepIdx) return "done";
  if (currentIdx === stepIdx) return "active";
  return "pending";
}

export const ArenaScoreboard = memo(function ArenaScoreboard({
  phase,
  mode,
  requestedModel,
  agents,
  bluePatch,
  liveElapsedMs,
  liveTotalTokens,
  liveTokPerSec,
  liveTtftMs,
  routedModels,
  summary,
  activeUnit,
  onSelectUnit,
  copiedPrReview,
  onCopyPrReview,
  onExportReport,
}: ArenaScoreboardProps) {
  const [postFinishExtraMs, setPostFinishExtraMs] = useState(0);

  useEffect(() => {
    if (phase !== "complete" || !summary) {
      setPostFinishExtraMs(0);
      return;
    }
    const finishedAt = Date.now();
    const id = window.setInterval(() => {
      const extra = Date.now() - finishedAt;
      if (summary.totalElapsedMs + extra >= summary.estimatedBaselineMs) {
        setPostFinishExtraMs(
          Math.max(0, summary.estimatedBaselineMs - summary.totalElapsedMs)
        );
        window.clearInterval(id);
      } else {
        setPostFinishExtraMs(extra);
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [phase, summary]);

  const totalFindings = Object.values(agents).reduce(
    (sum, a) => sum + a.findings.length,
    0
  );
  const mitigatedCount =
    summary?.breachesMitigated ??
    Object.values(agents).reduce(
      (sum, a) => sum + (a.verifyVerdict === "mitigated" ? a.findings.length : 0),
      0
    );
  const openCount = Math.max(0, totalFindings - mitigatedCount);

  const isActiveOrDone = phase !== "idle" || Boolean(summary);
  const fwProgress =
    phase === "complete"
      ? 100
      : phase === "verify"
        ? 86
        : phase === "patch"
          ? 62
          : phase === "raid"
            ? Math.min(44, 12 + Math.round(liveTotalTokens / 45))
            : 0;

  const fwElapsedMs = summary?.totalElapsedMs ?? liveElapsedMs;
  const effectiveTokens = summary?.totalTokens ?? Math.max(0, liveTotalTokens);
  const baselineTotalMs =
    summary?.estimatedBaselineMs ??
    (effectiveTokens > 0 ? Math.round((effectiveTokens / 48) * 1000 + 3600) : 0);

  const baselineCurrentMs =
    phase === "complete" && summary
      ? Math.min(baselineTotalMs, summary.totalElapsedMs + postFinishExtraMs)
      : Math.min(baselineTotalMs, liveElapsedMs);

  const baselineProgress =
    baselineTotalMs > 0
      ? Math.min(100, Math.max(1.5, (baselineCurrentMs / baselineTotalMs) * 100))
      : 0;
  const baselineRemainingSec = Math.max(
    0,
    (baselineTotalMs - baselineCurrentMs) / 1000
  );

  const displayTps = summary?.peakAgentTokPerSec || liveTokPerSec;
  const displayTtft = summary?.avgTtftMs || liveTtftMs;
  const modelsToShow = summary?.routedModels?.length ? summary.routedModels : routedModels;

  return (
    <section
      aria-label="Arena scoreboard and live speed race"
      className="arena-grid-bg border-b border-[#232733] bg-[#0D0F14] px-4 py-2.5"
    >
      <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-12">
        {/* LEFT WING: RED CORNER (OFFENSE) */}
        <div className="relative overflow-hidden rounded-md border border-[#FF3B5C]/25 bg-gradient-to-br from-[#FF3B5C]/[0.08] via-[#12141A] to-[#12141A] px-3.5 py-2.5 xl:col-span-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#FF6E86]">
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Red Corner · Offense</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold tracking-tight text-white tabular-nums">
                  {totalFindings}
                </span>
                <span className="text-xs text-[#A0A8B8]">
                  {totalFindings === 0
                    ? phase === "raid"
                      ? "probing target..."
                      : "breaches found"
                    : openCount === 0 && phase === "complete"
                      ? "found · 0 remaining"
                      : `exploits (${openCount} open)`}
                </span>
              </div>
            </div>
            <span className="rounded border border-[#FF3B5C]/30 bg-[#FF3B5C]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FF8599]">
              4x Swarm
            </span>
          </div>

          {/* Interactive 4-unit tactical status lights */}
          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            {RED_AGENTS.map((meta) => {
              const st = agents[meta.id].status;
              const selected = activeUnit === meta.id;
              const chipTone =
                st === "attacking" || st === "reattacking"
                  ? "border-[#FF3B5C]/70 bg-[#FF3B5C]/20 text-[#FFD6DD]"
                  : st === "breached" || st === "still_vulnerable"
                    ? "border-[#FF3B5C]/60 bg-[#FF3B5C]/15 text-[#FF90A2]"
                    : st === "mitigated"
                      ? "border-[#00D68F]/55 bg-[#00D68F]/15 text-[#7CFFD0]"
                      : st === "clear"
                        ? "border-[#2D3343] bg-[#171A22] text-[#8E98AB]"
                        : "border-[#232733] bg-[#0F1117] text-[#6B7487]";

              const dotTone =
                st === "attacking" || st === "reattacking"
                  ? "bg-[#FF3B5C] animate-pulse"
                  : st === "breached" || st === "still_vulnerable"
                    ? "bg-[#FF3B5C]"
                    : st === "mitigated" || st === "clear"
                      ? "bg-[#00D68F]"
                      : "bg-[#434B5E]";

              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => onSelectUnit(selected ? "all" : meta.id)}
                  title={`${meta.code} ${meta.name} (${st})`}
                  className={`flex cursor-pointer items-center justify-center gap-1 rounded border px-1.5 py-1 font-mono text-[10.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] ${chipTone} ${
                    selected ? "ring-1 ring-white/70" : ""
                  }`}
                >
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotTone}`} />
                  <span className="truncate">{meta.code.split("-")[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* CENTER STAGE: FIREWORKS ENGINE & LIVE DUAL-TRACK SPEED RACE */}
        <div className="flex flex-col justify-between rounded-md border border-[#FF6B1A]/30 bg-gradient-to-b from-[#FF6B1A]/[0.07] via-[#12141A] to-[#12141A] px-3.5 py-2.5 xl:col-span-6">
          {/* Top Row: Sequential 3-phase pills + Fireworks telemetry stats */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1" aria-label="Combat pipeline">
              {PIPELINE_STEPS.map((s, idx) => {
                const st = getStepState(phase, s.id);
                const pillClass =
                  st === "active"
                    ? s.id === "raid"
                      ? "border-[#FF3B5C]/65 bg-[#FF3B5C]/20 text-[#FFD0D8]"
                      : s.id === "patch"
                        ? "border-[#2997FF]/65 bg-[#2997FF]/20 text-[#CBE7FF]"
                        : "border-[#00D68F]/65 bg-[#00D68F]/20 text-[#BFFFE9]"
                    : st === "done"
                      ? "border-[#00D68F]/35 bg-[#00D68F]/10 text-[#6BF3C4]"
                      : "border-[#232733] bg-[#0D0F14] text-[#6B7487]";
                return (
                  <div key={s.id} className="flex items-center gap-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${pillClass}`}
                    >
                      <span className="font-mono text-[10px] opacity-75">{s.num}</span>
                      <span>{s.label}</span>
                      {st === "active" ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                      ) : null}
                    </span>
                    {idx < PIPELINE_STEPS.length - 1 ? (
                      <span className="h-px w-2 bg-[#2B3040]" aria-hidden="true" />
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1 text-[#FFA06B]">
                <Flame className="h-3.5 w-3.5 text-[#FF6B1A]" />
                {mode === "demo" ? "Demo" : formatShortModelName(requestedModel)}
              </span>
              <span className="text-[#F1F2F6] font-semibold">
                {displayTps > 0 ? `${displayTps.toLocaleString()} tok/s` : "— tok/s"}
              </span>
              <span className="text-[#8E98AB]">
                {displayTtft > 0 ? `${displayTtft}ms TTFT` : "— TTFT"}
              </span>
              {summary ? (
                <span className="rounded border border-[#FF6B1A]/45 bg-[#FF6B1A]/15 px-1.5 py-0.5 font-display text-xs font-bold text-[#FFB885]">
                  {summary.speedupFactor}x faster
                </span>
              ) : null}
            </div>
          </div>

          {/* Dual-Track Live Speed Race Bars */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-medium text-[#F1F2F6]">
                  <Zap className="h-3 w-3 text-[#FF6B1A]" />
                  Fireworks Parallel
                </span>
                <span className="font-mono tabular-nums text-[#E2E6F0]">
                  {phase === "complete" ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#00D68F]">
                      <CheckCircle2 className="h-3 w-3" />
                      {(fwElapsedMs / 1000).toFixed(2)}s
                    </span>
                  ) : isActiveOrDone ? (
                    `${(fwElapsedMs / 1000).toFixed(1)}s`
                  ) : (
                    "Standby"
                  )}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C202B]">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ease-out ${
                    phase === "complete"
                      ? "bg-gradient-to-r from-[#FF6B1A] via-[#FFB020] to-[#00D68F]"
                      : "bg-gradient-to-r from-[#FF3B5C] via-[#FF6B1A] to-[#FFB020]"
                  }`}
                  style={{ width: `${fwProgress}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#8E98AB]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#6B7487]" />
                  Sequential 48 tok/s
                </span>
                <span className="font-mono tabular-nums">
                  {isActiveOrDone && baselineTotalMs > 0
                    ? baselineRemainingSec <= 0.05
                      ? `Done (${(baselineTotalMs / 1000).toFixed(0)}s)`
                      : `${baselineProgress.toFixed(1)}% · ~${baselineRemainingSec.toFixed(0)}s left`
                    : "Baseline"}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#1C202B]">
                <div
                  className="h-full rounded-full bg-[#525B70] transition-[width] duration-150 ease-linear"
                  style={{ width: `${baselineProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Routed Models Strip */}
          {modelsToShow.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#1E222E] pt-1.5 text-[10.5px]">
              <span className="inline-flex items-center gap-1 text-[#6B7487]">
                <Cpu className="h-3 w-3 text-[#FF6B1A]" />
                Routed:
              </span>
              {modelsToShow.map((m) => (
                <span
                  key={m}
                  title={m}
                  className="rounded border border-[#2A2F3D] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[#CBD2E1]"
                >
                  {formatShortModelName(m)}
                </span>
              ))}
              {effectiveTokens > 0 ? (
                <span className="ml-auto font-mono text-[#6B7487] tabular-nums">
                  {effectiveTokens.toLocaleString()} tokens
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* RIGHT WING: BLUE CORNER (DEFENSE & DELIVERABLES) */}
        <div
          className={`relative overflow-hidden rounded-md border px-3.5 py-2.5 xl:col-span-3 ${
            phase === "complete" && openCount === 0 && totalFindings > 0
              ? "border-[#00D68F]/40 bg-gradient-to-bl from-[#00D68F]/[0.10] via-[#12141A] to-[#12141A]"
              : "border-[#2997FF]/25 bg-gradient-to-bl from-[#2997FF]/[0.08] via-[#12141A] to-[#12141A]"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div
                className={`flex items-center gap-1.5 text-[11px] font-medium ${
                  phase === "complete" && openCount === 0 && totalFindings > 0
                    ? "text-[#4FF2BA]"
                    : "text-[#6BB8FF]"
                }`}
              >
                {phase === "complete" && openCount === 0 && totalFindings > 0 ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <Shield className="h-3.5 w-3.5" />
                )}
                <span>Blue Corner · Defense</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold tracking-tight text-white tabular-nums">
                  {totalFindings > 0 ? `${mitigatedCount}/${totalFindings}` : bluePatch.status === "ready" ? "OK" : "—"}
                </span>
                <span className="text-xs text-[#A0A8B8]">
                  {phase === "patch"
                    ? "synthesizing patch..."
                    : phase === "verify"
                      ? "verifying fixes..."
                      : phase === "complete"
                        ? openCount === 0
                          ? "verified mitigated"
                          : "partial mitigation"
                        : "awaiting raid"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectUnit(activeUnit === "blue" ? "all" : "blue")}
              className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                activeUnit === "blue"
                  ? "border-[#2997FF] bg-[#2997FF]/25 text-white"
                  : "border-[#2997FF]/35 bg-[#2997FF]/10 text-[#7BC0FF] hover:bg-[#2997FF]/20"
              }`}
            >
              BLUE-01
            </button>
          </div>

          {/* Action deliverables strip */}
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              disabled={!summary}
              onClick={onCopyPrReview}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded border border-[#2997FF]/35 bg-[#2997FF]/10 px-2 py-1 text-[11px] font-medium text-[#A6D4FF] transition-colors hover:bg-[#2997FF]/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {copiedPrReview ? (
                <>
                  <Check className="h-3 w-3 text-[#00D68F]" />
                  Copied PR
                </>
              ) : (
                <>
                  <MessageSquareCode className="h-3 w-3" />
                  Copy PR Review
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!summary}
              onClick={onExportReport}
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded border border-[#2B3040] bg-[#171A22] px-2 py-1 text-[11px] font-medium text-[#CBD2E1] transition-colors hover:border-[#40485E] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              title="Download full Markdown audit report"
            >
              <Download className="h-3 w-3 text-[#00D68F]" />
              .md
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
