"use client";

import { memo, useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  FileCheck2,
  FileDiff,
  FlaskConical,
  RefreshCw,
} from "lucide-react";
import { DiffViewer } from "./DiffViewer";
import type { BluePatchState } from "@/lib/types";

export type WorkbenchTab = "source" | "diff" | "patched" | "tests";

interface CodeWorkbenchPaneProps {
  tab: WorkbenchTab;
  onTabChange: (tab: WorkbenchTab) => void;
  filename: string;
  onFilenameChange: (name: string) => void;
  language: string;
  onLanguageChange: (lang: string) => void;
  code: string;
  onCodeChange: (code: string) => void;
  highlightedRange: [number, number] | null;
  vulnerableLines: Set<number>;
  bluePatch: BluePatchState;
  onApplyPatchAndReaudit: () => void;
  isRunning: boolean;
}

const LANGUAGES = [
  "typescript",
  "javascript",
  "python",
  "go",
  "rust",
  "java",
  "php",
  "sql",
  "solidity",
];

export const CodeWorkbenchPane = memo(function CodeWorkbenchPane({
  tab,
  onTabChange,
  filename,
  onFilenameChange,
  language,
  onLanguageChange,
  code,
  onCodeChange,
  highlightedRange,
  vulnerableLines,
  bluePatch,
  onApplyPatchAndReaudit,
  isRunning,
}: CodeWorkbenchPaneProps) {
  const [copiedTab, setCopiedTab] = useState<string | null>(null);
  const lineCount = useMemo(() => Math.max(1, code.split("\n").length), [code]);

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedTab(key);
    setTimeout(() => setCopiedTab(null), 1600);
  };

  const tabs: {
    id: WorkbenchTab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }[] = [
    { id: "source", label: "Source", icon: <Code2 className="h-3.5 w-3.5" /> },
    {
      id: "diff",
      label: "Diff",
      icon: <FileDiff className="h-3.5 w-3.5" />,
      badge: bluePatch.patchedCode ? "Ready" : undefined,
    },
    {
      id: "patched",
      label: "Hardened",
      icon: <FileCheck2 className="h-3.5 w-3.5" />,
    },
    {
      id: "tests",
      label: "Tests",
      icon: <FlaskConical className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <section className="flex h-full min-h-[480px] flex-col border-b border-[#232733] bg-[#07080B] lg:border-b-0 lg:border-r">
      {/* Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232733] bg-[#12141A] px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1" role="tablist">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2997FF] ${
                  active
                    ? "border border-[#343A4D] bg-[#1B1F2A] text-white"
                    : "border border-transparent text-[#8E98AB] hover:text-white"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="rounded bg-[#00D68F]/20 px-1.5 py-0.2 text-[10px] font-semibold text-[#5CF5BE]">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {bluePatch.patchedCode && !isRunning ? (
          <button
            type="button"
            onClick={onApplyPatchAndReaudit}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#00D68F]/45 bg-[#00D68F]/14 px-2.5 py-1 text-xs font-medium text-[#8CFFD5] transition-colors hover:bg-[#00D68F]/24 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00D68F]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Apply patch &amp; re-raid
          </button>
        ) : null}
      </div>

      {/* Tab Content */}
      {tab === "source" ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1B1E28] bg-[#0D0F14] px-3 py-1.5 text-xs">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <label htmlFor="target-filename" className="sr-only">
                Target filename
              </label>
              <input
                id="target-filename"
                type="text"
                value={filename}
                onChange={(e) => onFilenameChange(e.target.value)}
                className="w-full max-w-[280px] rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-[#D0D6E2] focus:border-[#343A4D] focus:bg-[#07080B] focus:outline-none"
                placeholder="path/to/file.ts"
              />
              <label htmlFor="target-language" className="sr-only">
                Language
              </label>
              <select
                id="target-language"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value)}
                className="cursor-pointer rounded border border-[#2A2F3D] bg-[#14171F] px-2 py-0.5 font-mono text-[11px] text-[#9AA4B7] focus:border-[#2997FF] focus:outline-none"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#6B7487] tabular-nums">
              <span>{lineCount} lines</span>
              {vulnerableLines.size > 0 ? (
                <span className="rounded bg-[#FF3B5C]/16 px-1.5 py-0.5 text-[#FF8599]">
                  {vulnerableLines.size} flagged
                </span>
              ) : null}
            </div>
          </div>

          <div className="relative flex flex-1 overflow-auto bg-[#07080B] font-mono text-[12.5px] leading-[1.65]">
            <div
              aria-hidden="true"
              className="select-none border-r border-[#181B24] bg-[#0B0D12] py-3 text-right"
            >
              {Array.from({ length: lineCount }, (_, idx) => {
                const ln = idx + 1;
                const isSelected =
                  highlightedRange !== null &&
                  ln >= highlightedRange[0] &&
                  ln <= highlightedRange[1];
                const isVuln = vulnerableLines.has(ln);

                return (
                  <div
                    key={ln}
                    className={`px-2.5 text-[11px] tabular-nums ${
                      isSelected
                        ? "bg-[#FF3B5C]/35 text-white font-semibold"
                        : isVuln
                          ? "bg-[#FF3B5C]/15 text-[#FF8599]"
                          : "text-[#525A6E]"
                    }`}
                  >
                    {ln}
                  </div>
                );
              })}
            </div>
            <textarea
              value={code}
              onChange={(e) => onCodeChange(e.target.value)}
              spellCheck={false}
              aria-label="Source code to test"
              className="min-h-full flex-1 resize-none overflow-x-auto whitespace-pre bg-transparent p-3 font-mono text-[12.5px] leading-[1.65] text-[#E6E9F0] focus:outline-none"
              placeholder="Paste vulnerable API route, auth middleware, or tool handler here..."
            />
          </div>
        </div>
      ) : null}

      {tab === "diff" ? (
        <div className="flex-1 overflow-hidden">
          <DiffViewer
            filename={filename}
            originalCode={code}
            patchedCode={bluePatch.patchedCode}
            isPatching={bluePatch.status === "patching"}
          />
        </div>
      ) : null}

      {tab === "patched" ? (
        <div className="flex flex-1 flex-col overflow-hidden bg-[#07080B]">
          <div className="flex items-center justify-between border-b border-[#1B1E28] bg-[#0D0F14] px-3 py-2 text-xs">
            <span className="font-mono text-[#9AA4B7]">hardened/{filename}</span>
            <button
              type="button"
              disabled={!bluePatch.patchedCode}
              onClick={() => handleCopy("patched", bluePatch.patchedCode)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1 text-xs text-[#D0D6E2] transition-colors hover:border-[#40485E] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {copiedTab === "patched" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#00D68F]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy hardened code
                </>
              )}
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-3.5 font-mono text-[12.5px] leading-[1.6] text-[#E6E9F0]">
            {bluePatch.patchedCode ||
              (bluePatch.status === "patching"
                ? bluePatch.streamingText || "Synthesizing hardened replacement..."
                : "Launch a raid to generate a hardened replacement file.")}
          </pre>
        </div>
      ) : null}

      {tab === "tests" ? (
        <div className="flex flex-1 flex-col overflow-hidden bg-[#07080B]">
          <div className="flex items-center justify-between border-b border-[#1B1E28] bg-[#0D0F14] px-3 py-2 text-xs">
            <span className="font-mono text-[#9AA4B7]">
              security.regression.test.{language === "python" ? "py" : "ts"}
            </span>
            <button
              type="button"
              disabled={!bluePatch.regressionTests}
              onClick={() => handleCopy("tests", bluePatch.regressionTests)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1 text-xs text-[#D0D6E2] transition-colors hover:border-[#40485E] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {copiedTab === "tests" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#00D68F]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy test suite
                </>
              )}
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-3.5 font-mono text-[12.5px] leading-[1.6] text-[#D0D6E2]">
            {bluePatch.regressionTests ||
              "Automated exploit-blocking regression tests will appear after Blue-Team patching completes."}
          </pre>
        </div>
      ) : null}
    </section>
  );
});
