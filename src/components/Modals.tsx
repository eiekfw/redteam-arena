"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Flame, GitPullRequest, KeyRound, Loader2, X } from "lucide-react";

interface NexusSettingsModalProps {
  open: boolean;
  onClose: () => void;
  hasServerKey: boolean;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  model: string;
  onSaveModel: (model: string) => void;
}

const MODEL_SUGGESTIONS = [
  { id: "auto", label: "Nexus Auto (requires Nexus enrollment)" },
  {
    id: "accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast",
    label: "DeepSeek V4.1 Flash Ultra-Fast",
  },
  {
    id: "accounts/fireworks/routers/kimi-k3p1-pro-ultrafast",
    label: "Kimi K3.1 Pro Ultra-Fast",
  },
  { id: "accounts/fireworks/models/qwen4-max", label: "Qwen4 Max (Fireworks Open-Weight)" },
  { id: "accounts/fireworks/routers/glm-5p3-flash", label: "GLM-5.3 Flash (Fireworks Open-Weight)" },
];

export function NexusSettingsModal({
  open,
  onClose,
  hasServerKey,
  apiKey,
  onSaveApiKey,
  model,
  onSaveModel,
}: NexusSettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState(model);

  useEffect(() => {
    if (open) {
      setDraftKey(apiKey);
      setDraftModel(model);
    }
  }, [open, apiKey, model]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey.trim());
    onSaveModel(draftModel.trim() || "auto");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nexus-settings-title"
    >
      <div className="w-full max-w-lg rounded-md border border-[#343A4D] bg-[#12141A] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232733] px-4 py-3">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#FF6B1A]" />
            <h2
              id="nexus-settings-title"
              className="font-display text-sm font-semibold text-[#F1F2F6]"
            >
              Fireworks Nexus Engine Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cursor-pointer rounded p-1 text-[#8E98AB] hover:bg-[#1B1F2A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-4">
          <div className="space-y-1 rounded border border-[#232733] bg-[#0B0D12] p-3 text-xs text-[#9AA4B7]">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#D0D6E2]">Server environment key</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                  hasServerKey
                    ? "bg-[#00D68F]/15 text-[#5CF5BE]"
                    : "bg-[#FFB020]/15 text-[#FFE0A3]"
                }`}
              >
                {hasServerKey ? "Configured (.env.local)" : "Not set on server"}
              </span>
            </div>
            <p className="leading-relaxed">
              Calls target{" "}
              <span className="font-mono text-[#D0D6E2]">
                https://api.fireworks.ai/inference/v1
              </span>
              . Your BYOK key is kept only in browser session memory and sent per request.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="fw-api-key"
              className="flex items-center justify-between text-xs font-medium text-[#D0D6E2]"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-[#FF6B1A]" />
                Fireworks API Key (optional override)
              </span>
              <a
                href="https://fireworks.ai/account/api-keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#FFA06B] hover:underline"
              >
                Get key
                <ExternalLink className="h-3 w-3" />
              </a>
            </label>
            <input
              id="fw-api-key"
              type="password"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder={hasServerKey ? "Using server FIREWORKS_API_KEY" : "fw_..."}
              className="w-full rounded border border-[#2A2F3D] bg-[#07080B] px-3 py-2 font-mono text-xs text-[#F1F2F6] placeholder:text-[#525A6E] focus:border-[#FF6B1A] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="fw-model-id" className="block text-xs font-medium text-[#D0D6E2]">
              Routing Model ID
            </label>
            <input
              id="fw-model-id"
              type="text"
              value={draftModel}
              onChange={(e) => setDraftModel(e.target.value)}
              placeholder="auto"
              className="w-full rounded border border-[#2A2F3D] bg-[#07080B] px-3 py-2 font-mono text-xs text-[#F1F2F6] focus:border-[#FF6B1A] focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {MODEL_SUGGESTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDraftModel(item.id)}
                  className={`cursor-pointer rounded border px-2 py-1 text-[11px] transition-colors ${
                    draftModel === item.id
                      ? "border-[#FF6B1A]/70 bg-[#FF6B1A]/18 text-[#FFC4A0]"
                      : "border-[#2A2F3D] bg-[#0B0D12] text-[#8E98AB] hover:text-white"
                  }`}
                >
                  {item.id === "auto" ? "auto (Nexus Auto)" : item.id.split("/").pop()}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#232733] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded border border-[#2A2F3D] px-3 py-1.5 text-xs font-medium text-[#8E98AB] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded bg-[#FF6B1A] px-3.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-[#FF8542]"
            >
              Save engine config
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface GithubImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (payload: { filename: string; language: string; code: string }) => void;
}

export function GithubImportModal({
  open,
  onClose,
  onImported,
}: GithubImportModalProps) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as {
        filename?: string;
        language?: string;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data.code) {
        setError(data.error || "Could not import source from that URL.");
      } else {
        onImported({
          filename: data.filename || "github-file.ts",
          language: data.language || "typescript",
          code: data.code,
        });
        setUrl("");
        onClose();
      }
    } catch {
      setError("Network error while reaching GitHub import endpoint.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-import-title"
    >
      <div className="w-full max-w-lg rounded-md border border-[#343A4D] bg-[#12141A] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232733] px-4 py-3">
          <div className="flex items-center gap-2">
            <GitPullRequest className="h-4 w-4 text-[#2997FF]" />
            <h2
              id="github-import-title"
              className="font-display text-sm font-semibold text-[#F1F2F6]"
            >
              Import from GitHub File or Pull Request
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub import"
            className="cursor-pointer rounded p-1 text-[#8E98AB] hover:bg-[#1B1F2A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleImport} className="space-y-3.5 p-4">
          <div className="space-y-1.5">
            <label htmlFor="gh-url" className="block text-xs font-medium text-[#D0D6E2]">
              Public GitHub URL
            </label>
            <input
              id="gh-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/blob/main/src/api.ts or .../pull/42"
              className="w-full rounded border border-[#2A2F3D] bg-[#07080B] px-3 py-2 font-mono text-xs text-[#F1F2F6] placeholder:text-[#525A6E] focus:border-[#2997FF] focus:outline-none"
            />
            <p className="text-[11px] text-[#7A8499]">
              Supports <span className="font-mono">github.com/.../blob/...</span>,{" "}
              <span className="font-mono">github.com/.../pull/N</span>, and{" "}
              <span className="font-mono">raw.githubusercontent.com</span>.
            </p>
          </div>

          {error ? (
            <div className="rounded border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 p-2.5 text-xs text-[#FFC5CF]">
              {error}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-[#232733] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded border border-[#2A2F3D] px-3 py-1.5 text-xs font-medium text-[#8E98AB] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#2997FF] px-3.5 py-1.5 text-xs font-semibold text-black transition-colors hover:bg-[#52ADFF] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Load code
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
