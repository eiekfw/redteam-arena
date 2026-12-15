"use client";

import { memo, useMemo, useState } from "react";
import { createTwoFilesPatch, diffLines } from "diff";
import { Check, Copy, Download, FileDiff } from "lucide-react";

interface DiffViewerProps {
  filename: string;
  originalCode: string;
  patchedCode: string;
  isPatching: boolean;
}

interface DiffRow {
  type: "added" | "removed" | "context";
  oldLine: number | null;
  newLine: number | null;
  content: string;
}

export const DiffViewer = memo(function DiffViewer({
  filename,
  originalCode,
  patchedCode,
  isPatching,
}: DiffViewerProps) {
  const [copiedDiff, setCopiedDiff] = useState(false);

  const { rows, addedCount, removedCount, unifiedPatch } = useMemo(() => {
    if (!patchedCode) {
      return { rows: [] as DiffRow[], addedCount: 0, removedCount: 0, unifiedPatch: "" };
    }

    const parts = diffLines(originalCode, patchedCode);
    const out: DiffRow[] = [];
    let oldLine = 1;
    let newLine = 1;
    let added = 0;
    let removed = 0;

    for (const part of parts) {
      const lines = part.value.split("\n");
      if (lines[lines.length - 1] === "") {
        lines.pop();
      }
      for (const line of lines) {
        if (part.added) {
          out.push({ type: "added", oldLine: null, newLine: newLine++, content: line });
          added++;
        } else if (part.removed) {
          out.push({ type: "removed", oldLine: oldLine++, newLine: null, content: line });
          removed++;
        } else {
          out.push({
            type: "context",
            oldLine: oldLine++,
            newLine: newLine++,
            content: line,
          });
        }
      }
    }

    const patch = createTwoFilesPatch(
      `a/${filename}`,
      `b/${filename}`,
      originalCode,
      patchedCode,
      "vulnerable",
      "hardened"
    );

    return { rows: out, addedCount: added, removedCount: removed, unifiedPatch: patch };
  }, [filename, originalCode, patchedCode]);

  const handleCopyUnified = async () => {
    if (!unifiedPatch) return;
    await navigator.clipboard.writeText(unifiedPatch);
    setCopiedDiff(true);
    setTimeout(() => setCopiedDiff(false), 1800);
  };

  const handleDownloadPatched = () => {
    if (!patchedCode) return;
    const blob = new Blob([patchedCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const base = filename.split("/").pop() || "patched.ts";
    a.href = url;
    a.download = `hardened-${base}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!patchedCode) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#07080B] p-8 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#232733] bg-[#12141A] text-[#6B7487]">
          <FileDiff className="h-5 w-5" />
        </div>
        <div className="max-w-sm space-y-1">
          <p className="font-display text-sm font-semibold text-[#D0D6E2]">
            {isPatching
              ? "Blue Corner is synthesizing hardened patch..."
              : "Self-healing diff will appear here"}
          </p>
          <p className="text-xs leading-relaxed text-[#7A8499]">
            Launch a raid to trigger parallel red-team exploitation followed by automated defensive patching and verification.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-[#07080B]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E222E] bg-[#0D0F14] px-3 py-2">
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <span className="max-w-[240px] truncate text-[#9AA4B7]">{filename}</span>
          <span className="rounded bg-[#00D68F]/15 px-1.5 py-0.5 text-[#5CF5BE] tabular-nums">
            +{addedCount}
          </span>
          <span className="rounded bg-[#FF3B5C]/15 px-1.5 py-0.5 text-[#FF8599] tabular-nums">
            -{removedCount}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyUnified}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1 text-xs font-medium text-[#D0D6E2] transition-colors hover:border-[#40485E] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2997FF]"
          >
            {copiedDiff ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#00D68F]" />
                Copied diff
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy unified diff
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadPatched}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#2A2F3D] bg-[#14171F] px-2.5 py-1 text-xs font-medium text-[#D0D6E2] transition-colors hover:border-[#40485E] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2997FF]"
          >
            <Download className="h-3.5 w-3.5" />
            Download file
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto font-mono text-[12.5px] leading-[1.6]">
        <table className="w-full border-collapse">
          <tbody>
            {rows.map((row, idx) => {
              const rowBg =
                row.type === "added"
                  ? "bg-[#00D68F]/[0.10]"
                  : row.type === "removed"
                    ? "bg-[#FF3B5C]/[0.11]"
                    : "";
              const gutterText =
                row.type === "added"
                  ? "text-[#4FF2BA]/85"
                  : row.type === "removed"
                    ? "text-[#FF788E]/85"
                    : "text-[#525A6E]";
              const codeText =
                row.type === "added"
                  ? "text-[#B8FFE6]"
                  : row.type === "removed"
                    ? "text-[#FFC7D1]"
                    : "text-[#C9D0DE]";
              const sign =
                row.type === "added" ? "+" : row.type === "removed" ? "-" : " ";

              return (
                <tr key={idx} className={rowBg}>
                  <td
                    className={`w-10 select-none border-r border-[#181B24] px-2 text-right text-[11px] tabular-nums ${gutterText}`}
                  >
                    {row.oldLine ?? ""}
                  </td>
                  <td
                    className={`w-10 select-none border-r border-[#181B24] px-2 text-right text-[11px] tabular-nums ${gutterText}`}
                  >
                    {row.newLine ?? ""}
                  </td>
                  <td className={`w-7 select-none px-2 text-center font-semibold ${gutterText}`}>
                    {sign}
                  </td>
                  <td className={`whitespace-pre pr-4 ${codeText}`}>{row.content || " "}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
