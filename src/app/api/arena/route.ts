import { NextRequest } from "next/server";
import {
  RED_AGENTS,
  buildBlueTeamPrompt,
  buildRedTeamPrompt,
  buildVerifyPrompt,
  parseBlueTeamOutput,
  parseRedTeamOutput,
  parseVerifyOutput,
} from "@/lib/agents";
import { runDemoReplay } from "@/lib/demoReplay";
import {
  DEFAULT_FIREWORKS_MODEL,
  streamFireworksCompletion,
} from "@/lib/fireworks";
import type {
  AgentId,
  AgentTelemetry,
  ArenaSseEvent,
  AttackFinding,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ArenaRequestBody {
  code?: string;
  filename?: string;
  language?: string;
  model?: string;
  mode?: "live" | "demo";
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as ArenaRequestBody;
  const code = (body.code || "").trim();
  const filename = (body.filename || "target.ts").trim();
  const language = (body.language || "typescript").trim();
  const requestedModel =
    (body.model || "").trim() ||
    process.env.FIREWORKS_DEFAULT_MODEL ||
    DEFAULT_FIREWORKS_MODEL;
  const requestedMode = body.mode || "live";

  const headerKey = req.headers.get("x-fireworks-api-key")?.trim();
  const envKey = process.env.FIREWORKS_API_KEY?.trim();
  const apiKey =
    headerKey ||
    (envKey && envKey !== "fw_your_api_key_here" ? envKey : "");

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const emit = (event: ArenaSseEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const close = () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      };

      try {
        if (!code) {
          emit({
            type: "arena_error",
            code: "BAD_REQUEST",
            message: "Paste source code or select a preset before launching a raid.",
          });
          close();
          return;
        }

        if (code.length > 18000) {
          emit({
            type: "arena_error",
            code: "BAD_REQUEST",
            message: "Source file exceeds 18,000 characters. Trim to the target module or route.",
          });
          close();
          return;
        }

        if (requestedMode === "demo") {
          await runDemoReplay(emit, req.signal);
          close();
          return;
        }

        if (!apiKey) {
          emit({
            type: "arena_error",
            code: "MISSING_API_KEY",
            message:
              "Fireworks API key not configured. Add FIREWORKS_API_KEY to .env.local, paste your key in Nexus Settings, or run Demo Replay.",
          });
          close();
          return;
        }

        const startedAt = Date.now();
        const allTelemetries: AgentTelemetry[] = [];

        emit({
          type: "session_start",
          mode: "live",
          requestedModel,
          startedAt,
        });

        // PHASE 1: Parallel Red-Team Raid (4 specialist agents launched concurrently)
        emit({ type: "phase_change", phase: "raid" });

        const findingsByAgent = new Map<AgentId, AttackFinding[]>();
        const agentErrors: string[] = [];

        await Promise.all(
          RED_AGENTS.map(async (agent) => {
            emit({ type: "agent_start", agentId: agent.id, stage: "raid" });
            const prompt = buildRedTeamPrompt(agent, filename, code);
            try {
              const res = await streamFireworksCompletion({
                apiKey,
                model: requestedModel,
                system: prompt.system,
                user: prompt.user,
                temperature: 0.15,
                maxTokens: 2400,
                signal: req.signal,
                onDelta: (delta) => {
                  emit({
                    type: "agent_delta",
                    agentId: agent.id,
                    stage: "raid",
                    chunk: delta.chunk,
                    routedModel: delta.routedModel,
                    ttftMs: delta.ttftMs,
                    elapsedMs: delta.elapsedMs,
                    approxTokens: delta.approxTokens,
                    tokensPerSec: delta.tokensPerSec,
                  });
                },
              });

              const findings = parseRedTeamOutput(agent.id, res.text);
              findingsByAgent.set(agent.id, findings);
              allTelemetries.push(res.telemetry);

              emit({
                type: "agent_raid_complete",
                agentId: agent.id,
                findings,
                telemetry: res.telemetry,
              });
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : "Agent request failed";
              agentErrors.push(msg);
              emit({
                type: "agent_error",
                agentId: agent.id,
                stage: "raid",
                message: msg,
              });
            }
          })
        );

        if (req.signal.aborted) {
          close();
          return;
        }

        if (agentErrors.length === RED_AGENTS.length) {
          const firstErr = agentErrors[0] || "All Red-Team agents failed.";
          const isNexusGate =
            firstErr.includes("Nexus Auto") || firstErr.includes("403");
          emit({
            type: "arena_error",
            code: "UPSTREAM_ERROR",
            message: isNexusGate
              ? `${firstErr} Sign in at https://nexus.fireworks.ai to activate "auto", or switch to "deepseek-v4p1-flash-1214-ultrafast" in Nexus Settings.`
              : firstErr,
          });
          close();
          return;
        }

        const allFindings = Array.from(findingsByAgent.values()).flat();
        let breachesMitigated = 0;

        if (allFindings.length > 0) {
          // PHASE 2: Blue-Team Self-Healing Patcher
          emit({ type: "phase_change", phase: "patch" });
          emit({ type: "patch_start" });

          const bluePrompt = buildBlueTeamPrompt(filename, language, code, allFindings);
          const patchRes = await streamFireworksCompletion({
            apiKey,
            model: requestedModel,
            system: bluePrompt.system,
            user: bluePrompt.user,
            temperature: 0.1,
            maxTokens: 8000,
            signal: req.signal,
            onDelta: (delta) => {
              emit({
                type: "patch_delta",
                chunk: delta.chunk,
                routedModel: delta.routedModel,
                ttftMs: delta.ttftMs,
                elapsedMs: delta.elapsedMs,
                approxTokens: delta.approxTokens,
                tokensPerSec: delta.tokensPerSec,
              });
            },
          });

          allTelemetries.push(patchRes.telemetry);
          const parsedPatch = parseBlueTeamOutput(patchRes.text);
          const finalPatchedCode = parsedPatch.patchedCode || code;

          emit({
            type: "patch_complete",
            summary: parsedPatch.summary,
            securityChanges: parsedPatch.securityChanges,
            patchedCode: finalPatchedCode,
            regressionTests: parsedPatch.regressionTests,
            telemetry: patchRes.telemetry,
          });

          if (req.signal.aborted) {
            close();
            return;
          }

          // PHASE 3: Parallel Re-Attack Verification on patched code
          emit({ type: "phase_change", phase: "verify" });
          const breachedAgents = RED_AGENTS.filter(
            (a) => (findingsByAgent.get(a.id)?.length || 0) > 0
          );

          await Promise.all(
            breachedAgents.map(async (agent) => {
              const agentFindings = findingsByAgent.get(agent.id) || [];
              emit({ type: "agent_start", agentId: agent.id, stage: "verify" });
              const verifyPrompt = buildVerifyPrompt(
                agent,
                filename,
                agentFindings,
                finalPatchedCode
              );
              try {
                const verifyRes = await streamFireworksCompletion({
                  apiKey,
                  model: requestedModel,
                  system: verifyPrompt.system,
                  user: verifyPrompt.user,
                  temperature: 0.1,
                  maxTokens: 1600,
                  signal: req.signal,
                  onDelta: (delta) => {
                    emit({
                      type: "agent_delta",
                      agentId: agent.id,
                      stage: "verify",
                      chunk: delta.chunk,
                      routedModel: delta.routedModel,
                      ttftMs: delta.ttftMs,
                      elapsedMs: delta.elapsedMs,
                      approxTokens: delta.approxTokens,
                      tokensPerSec: delta.tokensPerSec,
                    });
                  },
                });

                allTelemetries.push(verifyRes.telemetry);
                const parsedVerify = parseVerifyOutput(verifyRes.text);
                if (parsedVerify.verdict === "mitigated") {
                  breachesMitigated += agentFindings.length;
                }

                emit({
                  type: "agent_verify_complete",
                  agentId: agent.id,
                  verdict: parsedVerify.verdict,
                  reason: parsedVerify.reason,
                  telemetry: verifyRes.telemetry,
                });
              } catch (err: unknown) {
                emit({
                  type: "agent_error",
                  agentId: agent.id,
                  stage: "verify",
                  message: err instanceof Error ? err.message : "Verification failed",
                });
              }
            })
          );
        }

        const totalElapsedMs = Math.max(1, Date.now() - startedAt);
        const totalTokens = allTelemetries.reduce((sum, t) => sum + t.completionTokens, 0);
        const peakAgentTokPerSec = allTelemetries.reduce(
          (max, t) => Math.max(max, t.tokensPerSec),
          0
        );
        const avgTtftMs =
          allTelemetries.length > 0
            ? Math.round(
                allTelemetries.reduce((sum, t) => sum + t.ttftMs, 0) /
                  allTelemetries.length
              )
            : 0;
        const aggregateTokPerSec = Math.round(
          totalTokens / Math.max(0.1, totalElapsedMs / 1000)
        );
        // Sequential 48 tok/s standard baseline comparison (tokens/48s + 600ms network/TTFT per turn)
        const estimatedBaselineMs = Math.round(
          (totalTokens / 48) * 1000 + allTelemetries.length * 600
        );
        const speedupFactor = Number(
          Math.max(1, estimatedBaselineMs / totalElapsedMs).toFixed(1)
        );
        const routedModels = Array.from(
          new Set(allTelemetries.map((t) => t.routedModel).filter(Boolean))
        );

        emit({ type: "phase_change", phase: "complete" });
        emit({
          type: "arena_complete",
          metrics: {
            mode: "live",
            totalElapsedMs,
            totalTurns: allTelemetries.length,
            totalTokens,
            aggregateTokPerSec,
            peakAgentTokPerSec,
            avgTtftMs,
            estimatedBaselineMs,
            speedupFactor,
            routedModels,
            breachesFound: allFindings.length,
            breachesMitigated,
          },
        });
        close();
      } catch (err: unknown) {
        emit({
          type: "arena_error",
          code: "UPSTREAM_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Unexpected Fireworks Nexus error.",
        });
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
