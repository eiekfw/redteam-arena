import OpenAI from "openai";
import type { AgentTelemetry } from "./types";

export const DEFAULT_FIREWORKS_BASE_URL = "https://api.fireworks.ai/inference/v1";
export const DEFAULT_FIREWORKS_MODEL = "auto";

export interface StreamCompletionOptions {
  apiKey: string;
  baseUrl?: string;
  model: string;
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onDelta: (info: {
    chunk: string;
    routedModel?: string;
    ttftMs?: number;
    elapsedMs: number;
    approxTokens: number;
    tokensPerSec: number;
  }) => void;
}

export interface StreamCompletionResult {
  text: string;
  telemetry: AgentTelemetry;
}

export function formatShortModelName(modelId: string): string {
  if (!modelId) return "auto";
  const cleaned = modelId
    .replace(/^accounts\/fireworks\/(models|routers)\//, "")
    .replace(/^fireworks\//, "");
  return cleaned;
}

export async function streamFireworksCompletion(
  opts: StreamCompletionOptions
): Promise<StreamCompletionResult> {
  const client = new OpenAI({
    apiKey: opts.apiKey,
    baseURL: opts.baseUrl || process.env.FIREWORKS_BASE_URL || DEFAULT_FIREWORKS_BASE_URL,
  });

  const startedAt = performance.now();
  let firstTokenAt: number | null = null;
  let routedModel = opts.model;
  let fullText = "";
  let promptTokens = 0;
  let completionTokens = 0;

  const stream = await client.chat.completions.create(
    {
      model: opts.model,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? 2400,
      reasoning_effort: "low",
      stream: true,
      stream_options: { include_usage: true },
    },
    { signal: opts.signal }
  );

  for await (const chunk of stream) {
    if (chunk.model && chunk.model !== "auto") {
      routedModel = chunk.model;
    }

    if (chunk.usage) {
      promptTokens = chunk.usage.prompt_tokens || promptTokens;
      completionTokens = chunk.usage.completion_tokens || completionTokens;
    }

    const choiceDelta = chunk.choices?.[0]?.delta as
      | { content?: string | null; reasoning_content?: string | null }
      | undefined;
    const contentDelta = choiceDelta?.content ?? "";
    const reasoningDelta = choiceDelta?.reasoning_content ?? "";

    if (contentDelta || reasoningDelta) {
      const now = performance.now();
      let ttftMs: number | undefined;
      if (firstTokenAt === null) {
        firstTokenAt = now;
        ttftMs = Math.round(firstTokenAt - startedAt);
      }
      if (contentDelta) {
        fullText += contentDelta;
      }
      const elapsedMs = Math.max(1, Math.round(now - startedAt));
      const approxTokens = Math.max(
        1,
        Math.round((fullText.length + (contentDelta ? 0 : reasoningDelta.length)) / 3.8)
      );
      const genSeconds = Math.max(0.05, (now - (firstTokenAt ?? startedAt)) / 1000);
      const tokensPerSec = Math.round(approxTokens / genSeconds);

      opts.onDelta({
        chunk: contentDelta || "",
        routedModel,
        ttftMs,
        elapsedMs,
        approxTokens,
        tokensPerSec,
      });
    }
  }

  const endedAt = performance.now();
  const elapsedMs = Math.max(1, Math.round(endedAt - startedAt));
  const ttftMs = firstTokenAt ? Math.round(firstTokenAt - startedAt) : elapsedMs;
  const finalCompletionTokens =
    completionTokens > 0 ? completionTokens : Math.max(1, Math.round(fullText.length / 3.8));
  const finalPromptTokens =
    promptTokens > 0
      ? promptTokens
      : Math.max(1, Math.round((opts.system.length + opts.user.length) / 4));
  const generationWindowSec = Math.max(0.05, (endedAt - (firstTokenAt ?? startedAt)) / 1000);
  const tokensPerSec = Math.round(finalCompletionTokens / generationWindowSec);

  return {
    text: fullText,
    telemetry: {
      requestedModel: opts.model,
      routedModel,
      ttftMs,
      elapsedMs,
      promptTokens: finalPromptTokens,
      completionTokens: finalCompletionTokens,
      tokensPerSec,
    },
  };
}
