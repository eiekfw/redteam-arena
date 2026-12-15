"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Flame,
  GitPullRequest,
  Layers,
  Loader2,
  Play,
  Settings2,
  Shield,
  ShieldCheck,
  Square,
  Swords,
} from "lucide-react";
import { RED_AGENTS } from "@/lib/agents";
import { formatShortModelName } from "@/lib/fireworks";
import { buildGitHubPrReviewMarkdown } from "@/lib/prReview";
import { CODE_PRESETS } from "@/lib/presets";
import type {
  AgentId,
  ArenaPhase,
  ArenaSseEvent,
  ArenaSummaryMetrics,
  BluePatchState,
  RedAgentState,
} from "@/lib/types";
import { AgentCard } from "./AgentCard";
import { ArenaScoreboard, type UnitFilter } from "./ArenaScoreboard";
import { CodeWorkbenchPane, type WorkbenchTab } from "./CodeWorkbenchPane";
import { GithubImportModal, NexusSettingsModal } from "./Modals";

interface ArenaWorkbenchProps {
  initialHasServerKey: boolean;
  initialDefaultModel: string;
}

function createInitialAgents(): Record<AgentId, RedAgentState> {
  return {
    injection: {
      agentId: "injection",
      status: "idle",
      streamingText: "",
      findings: [],
      raidTelemetry: null,
      verifyStreamingText: "",
      verifyVerdict: null,
      verifyReason: "",
      verifyTelemetry: null,
    },
    auth: {
      agentId: "auth",
      status: "idle",
      streamingText: "",
      findings: [],
      raidTelemetry: null,
      verifyStreamingText: "",
      verifyVerdict: null,
      verifyReason: "",
      verifyTelemetry: null,
    },
    logic: {
      agentId: "logic",
      status: "idle",
      streamingText: "",
      findings: [],
      raidTelemetry: null,
      verifyStreamingText: "",
      verifyVerdict: null,
      verifyReason: "",
      verifyTelemetry: null,
    },
    boundary: {
      agentId: "boundary",
      status: "idle",
      streamingText: "",
      findings: [],
      raidTelemetry: null,
      verifyStreamingText: "",
      verifyVerdict: null,
      verifyReason: "",
      verifyTelemetry: null,
    },
  };
}

function createInitialBluePatch(): BluePatchState {
  return {
    status: "idle",
    streamingText: "",
    summary: "",
    securityChanges: [],
    patchedCode: "",
    regressionTests: "",
    telemetry: null,
  };
}

export function ArenaWorkbench({
  initialHasServerKey,
  initialDefaultModel,
}: ArenaWorkbenchProps) {
  const defaultPreset = CODE_PRESETS[0];

  const [selectedPresetId, setSelectedPresetId] = useState<string>(defaultPreset.id);
  const [filename, setFilename] = useState<string>(defaultPreset.filename);
  const [language, setLanguage] = useState<string>(defaultPreset.language);
  const [code, setCode] = useState<string>(defaultPreset.code);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("source");
  const [activeUnit, setActiveUnit] = useState<UnitFilter>("all");
  const [highlightedRange, setHighlightedRange] = useState<[number, number] | null>(null);

  const [hasServerKey] = useState<boolean>(initialHasServerKey);
  const [userApiKey, setUserApiKey] = useState<string>("");
  const [model, setModel] = useState<string>(initialDefaultModel || "auto");
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [githubOpen, setGithubOpen] = useState<boolean>(false);

  const [phase, setPhase] = useState<ArenaPhase>("idle");
  const [sessionMode, setSessionMode] = useState<"live" | "demo">("live");
  const [agents, setAgents] = useState<Record<AgentId, RedAgentState>>(createInitialAgents);
  const [bluePatch, setBluePatch] = useState<BluePatchState>(createInitialBluePatch);
  const [summary, setSummary] = useState<ArenaSummaryMetrics | null>(null);
  const [arenaError, setArenaError] = useState<{
    message: string;
    code?: string;
  } | null>(null);

  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(0);
  const [liveStatsByAgent, setLiveStatsByAgent] = useState<
    Partial<Record<AgentId, { model?: string; tps: number; ttft: number }>>
  >({});
  const [liveTokensByStream, setLiveTokensByStream] = useState<Record<string, number>>({});
  const [liveRoutedModels, setLiveRoutedModels] = useState<string[]>([]);
  const [copiedPrReview, setCopiedPrReview] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const runStartRef = useRef<number | null>(null);

  const isRunning = phase === "raid" || phase === "patch" || phase === "verify";
  const hasAnyKey = hasServerKey || Boolean(userApiKey.trim());

  useEffect(() => {
    try {
      const savedKey = window.sessionStorage.getItem("redteam_fw_key");
      const savedModel = window.sessionStorage.getItem("redteam_fw_model");
      if (savedKey) setUserApiKey(savedKey);
      if (savedModel) setModel(savedModel);
    } catch {
      // sessionStorage unavailable
    }
  }, []);

  const handleSaveApiKey = useCallback((key: string) => {
    setUserApiKey(key);
    try {
      if (key) window.sessionStorage.setItem("redteam_fw_key", key);
      else window.sessionStorage.removeItem("redteam_fw_key");
    } catch {
      // ignore
    }
  }, []);

  const handleSaveModel = useCallback((m: string) => {
    setModel(m);
    try {
      window.sessionStorage.setItem("redteam_fw_model", m);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      if (runStartRef.current) {
        setLiveElapsedMs(Date.now() - runStartRef.current);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const resetArenaState = useCallback(() => {
    setAgents(createInitialAgents());
    setBluePatch(createInitialBluePatch());
    setSummary(null);
    setArenaError(null);
    setLiveStatsByAgent({});
    setLiveTokensByStream({});
    setLiveRoutedModels([]);
    setLiveElapsedMs(0);
    setHighlightedRange(null);
    setCopiedPrReview(false);
  }, []);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const found = CODE_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      setSelectedPresetId(found.id);
      setFilename(found.filename);
      setLanguage(found.language);
      setCode(found.code);
      setActiveTab("source");
      setActiveUnit("all");
      setPhase("idle");
      resetArenaState();
    },
    [resetArenaState]
  );

  const handleGithubImported = useCallback(
    (payload: { filename: string; language: string; code: string }) => {
      setSelectedPresetId("custom");
      setFilename(payload.filename);
      setLanguage(payload.language);
      setCode(payload.code);
      setActiveTab("source");
      setActiveUnit("all");
      setPhase("idle");
      resetArenaState();
    },
    [resetArenaState]
  );

  const handleSelectLines = useCallback((start: number, end: number) => {
    setHighlightedRange([start, end]);
    setActiveTab("source");
  }, []);

  const vulnerableLines = useMemo(() => {
    const set = new Set<number>();
    for (const agent of Object.values(agents)) {
      for (const f of agent.findings) {
        for (let ln = f.lineStart; ln <= f.lineEnd; ln++) {
          set.add(ln);
        }
      }
    }
    return set;
  }, [agents]);

  const livePeakTps = useMemo(() => {
    const vals = Object.values(liveStatsByAgent).map((s) => s?.tps || 0);
    return vals.length ? Math.max(...vals) : 0;
  }, [liveStatsByAgent]);

  const liveAvgTtft = useMemo(() => {
    const vals = Object.values(liveStatsByAgent)
      .map((s) => s?.ttft || 0)
      .filter((v) => v > 0);
    if (!vals.length) return 0;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [liveStatsByAgent]);

  const liveTotalTokens = useMemo(
    () => Object.values(liveTokensByStream).reduce((sum, n) => sum + n, 0),
    [liveTokensByStream]
  );

  const processEvent = useCallback((evt: ArenaSseEvent) => {
    switch (evt.type) {
      case "session_start":
        setSessionMode(evt.mode);
        break;
      case "phase_change":
        setPhase(evt.phase);
        break;
      case "agent_start":
        setAgents((prev) => ({
          ...prev,
          [evt.agentId]: {
            ...prev[evt.agentId],
            status: evt.stage === "raid" ? "attacking" : "reattacking",
            error: undefined,
          },
        }));
        break;
      case "agent_delta":
        setAgents((prev) => ({
          ...prev,
          [evt.agentId]:
            evt.stage === "raid"
              ? {
                  ...prev[evt.agentId],
                  streamingText: prev[evt.agentId].streamingText + evt.chunk,
                }
              : {
                  ...prev[evt.agentId],
                  verifyStreamingText: prev[evt.agentId].verifyStreamingText + evt.chunk,
                },
        }));
        setLiveStatsByAgent((prev) => ({
          ...prev,
          [evt.agentId]: {
            model: evt.routedModel || prev[evt.agentId]?.model,
            tps: evt.tokensPerSec || prev[evt.agentId]?.tps || 0,
            ttft: evt.ttftMs || prev[evt.agentId]?.ttft || 0,
          },
        }));
        setLiveTokensByStream((prev) => ({
          ...prev,
          [`${evt.stage}:${evt.agentId}`]: evt.approxTokens,
        }));
        if (evt.routedModel) {
          setLiveRoutedModels((prev) =>
            prev.includes(evt.routedModel!) ? prev : [...prev, evt.routedModel!]
          );
        }
        break;
      case "agent_raid_complete":
        setAgents((prev) => ({
          ...prev,
          [evt.agentId]: {
            ...prev[evt.agentId],
            status: evt.findings.length > 0 ? "breached" : "clear",
            findings: evt.findings,
            raidTelemetry: evt.telemetry,
          },
        }));
        if (evt.telemetry.routedModel) {
          setLiveRoutedModels((prev) =>
            prev.includes(evt.telemetry.routedModel)
              ? prev
              : [...prev, evt.telemetry.routedModel]
          );
        }
        break;
      case "agent_verify_complete":
        setAgents((prev) => ({
          ...prev,
          [evt.agentId]: {
            ...prev[evt.agentId],
            status: evt.verdict,
            verifyVerdict: evt.verdict,
            verifyReason: evt.reason,
            verifyTelemetry: evt.telemetry,
          },
        }));
        break;
      case "agent_error":
        setAgents((prev) => ({
          ...prev,
          [evt.agentId]: {
            ...prev[evt.agentId],
            status: "error",
            error: evt.message,
          },
        }));
        break;
      case "patch_start":
        setBluePatch((prev) => ({
          ...prev,
          status: "patching",
          streamingText: "",
        }));
        break;
      case "patch_delta":
        setBluePatch((prev) => ({
          ...prev,
          streamingText: prev.streamingText + evt.chunk,
        }));
        setLiveTokensByStream((prev) => ({
          ...prev,
          patch: evt.approxTokens,
        }));
        if (evt.routedModel) {
          setLiveRoutedModels((prev) =>
            prev.includes(evt.routedModel!) ? prev : [...prev, evt.routedModel!]
          );
        }
        break;
      case "patch_complete":
        setBluePatch({
          status: "ready",
          streamingText: "",
          summary: evt.summary,
          securityChanges: evt.securityChanges,
          patchedCode: evt.patchedCode,
          regressionTests: evt.regressionTests,
          telemetry: evt.telemetry,
        });
        setActiveTab("diff");
        if (evt.telemetry.routedModel) {
          setLiveRoutedModels((prev) =>
            prev.includes(evt.telemetry.routedModel)
              ? prev
              : [...prev, evt.telemetry.routedModel]
          );
        }
        break;
      case "arena_complete":
        setSummary(evt.metrics);
        setLiveElapsedMs(evt.metrics.totalElapsedMs);
        break;
      case "arena_error":
        setPhase("error");
        setArenaError({ message: evt.message, code: evt.code });
        break;
    }
  }, []);

  const runArena = useCallback(
    async (mode: "live" | "demo", overrideCode?: string, overrideModel?: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      resetArenaState();
      setSessionMode(mode);
      setPhase("raid");
      setActiveUnit("all");
      runStartRef.current = Date.now();

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (userApiKey.trim()) {
          headers["x-fireworks-api-key"] = userApiKey.trim();
        }

        const res = await fetch("/api/arena", {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            code: overrideCode ?? code,
            filename,
            language,
            model: overrideModel ?? model,
            mode,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Arena API error (HTTP ${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split("\n\n");
          buffer = frames.pop() || "";

          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              const evt = JSON.parse(line.slice(6)) as ArenaSseEvent;
              processEvent(evt);
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setPhase("idle");
        } else {
          setPhase("error");
          setArenaError({
            message: err instanceof Error ? err.message : "Failed to run raid.",
          });
        }
      }
    },
    [code, filename, language, model, processEvent, resetArenaState, userApiKey]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setPhase("idle");
  }, []);

  const handleApplyPatchAndReaudit = useCallback(() => {
    if (!bluePatch.patchedCode) return;
    const nextCode = bluePatch.patchedCode;
    setCode(nextCode);
    setSelectedPresetId("custom");
    setActiveTab("source");
    void runArena(hasAnyKey ? "live" : "demo", nextCode);
  }, [bluePatch.patchedCode, hasAnyKey, runArena]);

  const handleExportReport = useCallback(() => {
    const md = buildGitHubPrReviewMarkdown({
      filename,
      language,
      originalCode: code,
      agents,
      bluePatch,
      summary,
      requestedModel: model,
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `redteam-report-${filename.split("/").pop() || "audit"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [agents, bluePatch, code, filename, language, model, summary]);

  const handleCopyPrReview = useCallback(async () => {
    const md = buildGitHubPrReviewMarkdown({
      filename,
      language,
      originalCode: code,
      agents,
      bluePatch,
      summary,
      requestedModel: model,
    });
    await navigator.clipboard.writeText(md);
    setCopiedPrReview(true);
    setTimeout(() => setCopiedPrReview(false), 2000);
  }, [agents, bluePatch, code, filename, language, model, summary]);

  const visibleAgents = useMemo(() => {
    if (activeUnit === "blue") return [];
    if (activeUnit === "all") return RED_AGENTS;
    return RED_AGENTS.filter((a) => a.id === activeUnit);
  }, [activeUnit]);

  const showBluePanel = activeUnit === "all" || activeUnit === "blue";

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0B0E] text-[#F1F2F6]">
      {/* Top Tactical Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[#232733] bg-[#0B0D12]/95 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2">
          {/* Emblem & Title */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-md border border-[#FF3B5C]/45 bg-gradient-to-br from-[#FF3B5C]/25 via-[#FF6B1A]/20 to-[#2997FF]/20 text-white">
              <Swords className="h-4 w-4 text-[#FF8599]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm font-bold tracking-tight text-white leading-none">
                  RedTeam Arena
                </h1>
                <span className="hidden rounded border border-[#FF6B1A]/35 bg-[#FF6B1A]/12 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#FFA06B] sm:inline-block">
                  Fireworks Nexus
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#7A8499]">
                Live Red vs Blue code defense sandbox
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="preset-select" className="sr-only">
              Select vulnerable code preset
            </label>
            <select
              id="preset-select"
              value={selectedPresetId}
              disabled={isRunning}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="cursor-pointer rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1.5 text-xs font-medium text-[#D0D6E2] focus:border-[#2997FF] focus:outline-none disabled:opacity-50"
            >
              {CODE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.title} ({preset.stackLabel})
                </option>
              ))}
              {selectedPresetId === "custom" ? (
                <option value="custom">Custom / GitHub source</option>
              ) : null}
            </select>

            <button
              type="button"
              disabled={isRunning}
              onClick={() => setGithubOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1.5 text-xs font-medium text-[#D0D6E2] transition-colors hover:border-[#2997FF]/55 hover:text-white disabled:opacity-50"
            >
              <GitPullRequest className="h-3.5 w-3.5 text-[#2997FF]" />
              GitHub URL
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1.5 text-xs font-medium text-[#D0D6E2] transition-colors hover:border-[#FF6B1A]/60 hover:text-white"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  hasAnyKey ? "bg-[#00D68F]" : "bg-[#FFB020]"
                }`}
              />
              <Settings2 className="h-3.5 w-3.5 text-[#FF6B1A]" />
              <span className="max-w-[180px] truncate font-mono text-[11px]">
                {model === "auto" ? "Nexus Auto" : formatShortModelName(model)}
              </span>
            </button>

            {!isRunning ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void runArena("demo")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1.5 text-xs font-medium text-[#B4BCCB] transition-colors hover:border-[#FF6B1A]/50 hover:text-white"
                  title="Preview 3-phase flow without using API credits"
                >
                  <Play className="h-3 w-3 text-[#FF6B1A]" />
                  Demo
                </button>

                <button
                  type="button"
                  onClick={() => void runArena("live")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#FF3B5C] px-3.5 py-1.5 font-display text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#FF5773] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8599]"
                >
                  <Flame className="h-3.5 w-3.5" />
                  Launch Raid
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#FF3B5C]/70 bg-[#FF3B5C]/20 px-3.5 py-1.5 font-display text-xs font-semibold text-[#FFD6DD] transition-colors hover:bg-[#FF3B5C]/30"
              >
                <Square className="h-3 w-3 fill-current" />
                Abort Raid
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Centerpiece: Arena Scoreboard & Dual-Track Live Speed Race Stage */}
      <ArenaScoreboard
        phase={phase}
        mode={sessionMode}
        requestedModel={model}
        agents={agents}
        bluePatch={bluePatch}
        liveElapsedMs={liveElapsedMs}
        liveTotalTokens={liveTotalTokens}
        liveTokPerSec={livePeakTps}
        liveTtftMs={liveAvgTtft}
        routedModels={liveRoutedModels}
        summary={summary}
        activeUnit={activeUnit}
        onSelectUnit={setActiveUnit}
        copiedPrReview={copiedPrReview}
        onCopyPrReview={() => void handleCopyPrReview()}
        onExportReport={handleExportReport}
      />

      {/* Actionable Error Banner */}
      {arenaError ? (
        <div className="border-b border-[#FFB020]/40 bg-[#FFB020]/10 px-4 py-2 text-xs text-[#FFE5B4]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#FFB020]" />
              <span>{arenaError.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {arenaError.code === "MISSING_API_KEY" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="cursor-pointer rounded border border-[#FFB020]/50 bg-[#FFB020]/18 px-2.5 py-1 font-medium text-[#FFE5B4] hover:bg-[#FFB020]/28"
                  >
                    Add Fireworks Key
                  </button>
                  <button
                    type="button"
                    onClick={() => void runArena("demo")}
                    className="cursor-pointer rounded bg-[#FF6B1A] px-2.5 py-1 font-semibold text-black hover:bg-[#FF8542]"
                  >
                    Run Demo
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const fallback =
                        "accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast";
                      handleSaveModel(fallback);
                      void runArena("live", undefined, fallback);
                    }}
                    className="cursor-pointer rounded bg-[#FF6B1A] px-2.5 py-1 font-semibold text-black hover:bg-[#FF8542]"
                  >
                    Switch to DeepSeek V4.1 Ultra-Fast
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="cursor-pointer rounded border border-[#FFB020]/50 bg-[#FFB020]/18 px-2.5 py-1 font-medium text-[#FFE5B4] hover:bg-[#FFB020]/28"
                  >
                    Nexus Settings
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Asymmetric Combat Deck: Left 52% Code/Diff Well | Right 48% Tactical Inspector */}
      <main className="grid flex-1 grid-cols-1 lg:grid-cols-12 lg:overflow-hidden">
        <div className="lg:col-span-6 lg:h-[calc(100vh-192px)]">
          <CodeWorkbenchPane
            tab={activeTab}
            onTabChange={setActiveTab}
            filename={filename}
            onFilenameChange={setFilename}
            language={language}
            onLanguageChange={setLanguage}
            code={code}
            onCodeChange={(next) => {
              setCode(next);
              setSelectedPresetId("custom");
            }}
            highlightedRange={highlightedRange}
            vulnerableLines={vulnerableLines}
            bluePatch={bluePatch}
            onApplyPatchAndReaudit={handleApplyPatchAndReaudit}
            isRunning={isRunning}
          />
        </div>

        {/* Right Stage: Tactical Unit Dock + Live Combat Cards */}
        <section className="flex flex-col overflow-hidden bg-[#0A0B0E] lg:col-span-6 lg:h-[calc(100vh-192px)]">
          {/* Tactical Unit Dock (always visible above the fold!) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232733] bg-[#12141A] px-3 py-1.5">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Combat unit filter">
              <button
                type="button"
                role="tab"
                aria-selected={activeUnit === "all"}
                onClick={() => setActiveUnit("all")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeUnit === "all"
                    ? "border border-[#343A4D] bg-[#1B1F2A] text-white"
                    : "border border-transparent text-[#8E98AB] hover:text-white"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                All Units
              </button>

              {RED_AGENTS.map((meta) => {
                const st = agents[meta.id].status;
                const count = agents[meta.id].findings.length;
                const active = activeUnit === meta.id;
                const dotClass =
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
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveUnit(meta.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                      active
                        ? "border border-[#FF3B5C]/55 bg-[#FF3B5C]/15 text-white"
                        : "border border-transparent text-[#8E98AB] hover:text-white"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    <span>{meta.code}</span>
                    {count > 0 ? (
                      <span className="rounded bg-[#07080B] px-1 text-[10px] text-[#FF8599]">
                        {count}
                      </span>
                    ) : null}
                  </button>
                );
              })}

              <button
                type="button"
                role="tab"
                aria-selected={activeUnit === "blue"}
                onClick={() => setActiveUnit("blue")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                  activeUnit === "blue"
                    ? "border border-[#2997FF]/60 bg-[#2997FF]/18 text-white"
                    : "border border-transparent text-[#7BC0FF] hover:text-white"
                }`}
              >
                <Shield className="h-3 w-3 text-[#2997FF]" />
                <span>BLUE-01</span>
              </button>
            </div>
          </div>

          {/* Scrollable Combat Inspector */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {visibleAgents.length > 0 ? (
              <div
                className={
                  activeUnit === "all"
                    ? "grid grid-cols-1 gap-3 xl:grid-cols-2"
                    : "grid grid-cols-1 gap-3"
                }
              >
                {visibleAgents.map((meta) => {
                  const live = liveStatsByAgent[meta.id];
                  return (
                    <AgentCard
                      key={meta.id}
                      meta={meta}
                      state={agents[meta.id]}
                      liveModel={live?.model}
                      liveTps={live?.tps}
                      liveTtft={live?.ttft}
                      expanded={activeUnit !== "all"}
                      onSelectLines={handleSelectLines}
                    />
                  );
                })}
              </div>
            ) : null}

            {/* Blue Corner Patch Architect Panel */}
            {showBluePanel ? (
              <div
                className={`overflow-hidden rounded-md border bg-[#12141A] transition-colors ${
                  bluePatch.status === "patching"
                    ? "border-[#2997FF]/65"
                    : bluePatch.status === "ready"
                      ? "border-[#2997FF]/45"
                      : "border-[#232733]"
                }`}
              >
                <div className="h-[2px] w-full bg-[#2997FF]" aria-hidden="true" />
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222E] px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-[#2997FF]" />
                    <span className="rounded border border-[#2997FF]/35 bg-[#07080B] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#7BC0FF]">
                      BLUE-01
                    </span>
                    <h2 className="font-display text-sm font-semibold text-[#F1F2F6]">
                      Self-Healing Patch Architect
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    {bluePatch.telemetry ? (
                      <span className="font-mono text-[11px] text-[#8E98AB] tabular-nums">
                        {formatShortModelName(bluePatch.telemetry.routedModel)} ·{" "}
                        <span className="text-[#FFA06B]">
                          {bluePatch.telemetry.tokensPerSec} tok/s
                        </span>
                      </span>
                    ) : null}
                    {bluePatch.status === "patching" ? (
                      <span className="inline-flex items-center gap-1.5 rounded border border-[#2997FF]/55 bg-[#2997FF]/18 px-2 py-0.5 text-[11px] font-semibold text-[#C2E2FF]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Patching
                      </span>
                    ) : bluePatch.status === "ready" ? (
                      <span className="inline-flex items-center gap-1.5 rounded border border-[#00D68F]/50 bg-[#00D68F]/16 px-2 py-0.5 text-[11px] font-semibold text-[#8CFFD5]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Patch Ready
                      </span>
                    ) : (
                      <span className="rounded border border-[#262B38] bg-[#0B0D12] px-2 py-0.5 text-[11px] text-[#6B7487]">
                        Awaiting findings
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3.5 text-xs">
                  {bluePatch.status === "idle" ? (
                    <p className="text-[#7A8499]">
                      Automatically synthesizes a drop-in hardened replacement, unified diff, and exploit-blocking regression tests the moment Red Corner breaches the target.
                    </p>
                  ) : null}

                  {bluePatch.status === "patching" ? (
                    <pre className="max-h-40 overflow-auto rounded border border-[#232733] bg-[#07080B] p-2.5 font-mono text-[11.5px] leading-relaxed text-[#B4DBFF] whitespace-pre-wrap">
                      {bluePatch.streamingText || "Generating hardened patch via Fireworks Nexus..."}
                    </pre>
                  ) : null}

                  {bluePatch.status === "ready" ? (
                    <div className="space-y-2.5">
                      <p className="leading-relaxed text-[#D0D6E2]">{bluePatch.summary}</p>
                      {bluePatch.securityChanges.length > 0 ? (
                        <ul className="space-y-1.5 text-[#9AA4B7]">
                          {bluePatch.securityChanges.map((change, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2997FF]" />
                              <span className="leading-relaxed">{change}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveTab("diff")}
                          className="cursor-pointer rounded border border-[#2997FF]/45 bg-[#2997FF]/15 px-2.5 py-1 text-xs font-medium text-[#A6D4FF] hover:bg-[#2997FF]/25"
                        >
                          Inspect Diff
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab("tests")}
                          className="cursor-pointer rounded border border-[#2A2F3D] bg-[#0B0D12] px-2.5 py-1 text-xs font-medium text-[#D0D6E2] hover:border-[#40485E]"
                        >
                          View Regression Tests
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </main>

      {/* Modals */}
      <NexusSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        hasServerKey={hasServerKey}
        apiKey={userApiKey}
        onSaveApiKey={handleSaveApiKey}
        model={model}
        onSaveModel={handleSaveModel}
      />

      <GithubImportModal
        open={githubOpen}
        onClose={() => setGithubOpen(false)}
        onImported={handleGithubImported}
      />
    </div>
  );
}
