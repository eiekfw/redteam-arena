import { createTwoFilesPatch } from "diff";
import { formatShortModelName } from "./fireworks";
import type {
  AgentId,
  ArenaSummaryMetrics,
  BluePatchState,
  RedAgentState,
} from "./types";

export interface PrReviewParams {
  filename: string;
  language: string;
  originalCode: string;
  agents: Record<AgentId, RedAgentState>;
  bluePatch: BluePatchState;
  summary: ArenaSummaryMetrics | null;
  requestedModel: string;
}

export function buildGitHubPrReviewMarkdown({
  filename,
  language,
  originalCode,
  agents,
  bluePatch,
  summary,
  requestedModel,
}: PrReviewParams): string {
  const agentList = Object.values(agents);
  const allFindings = agentList.flatMap((a) =>
    a.findings.map((f) => ({
      finding: f,
      verdict: a.verifyVerdict,
      verifyReason: a.verifyReason,
    }))
  );

  const mitigatedCount =
    summary?.breachesMitigated ??
    allFindings.filter((item) => item.verdict === "mitigated").length;
  const totalCount = summary?.breachesFound ?? allFindings.length;
  const allSafe = totalCount === 0 || mitigatedCount >= totalCount;

  const statusHeadline =
    totalCount === 0
      ? "PASS — No exploitable vulnerabilities detected"
      : allSafe
        ? `SELF-HEALED & VERIFIED — ${mitigatedCount}/${totalCount} exploits mitigated`
        : `ACTION REQUIRED — ${mitigatedCount}/${totalCount} exploits mitigated`;

  const modelsDisplay = summary?.routedModels?.length
    ? summary.routedModels.map(formatShortModelName).join(", ")
    : formatShortModelName(requestedModel);

  const lines: string[] = [
    `## RedTeam Arena — Automated Security Review`,
    ``,
    `**Verdict:** \`${statusHeadline}\``,
    ``,
    `| Metric | Value |`,
    `| --- | --- |`,
    `| Target File | \`${filename}\` (\`${language}\`) |`,
    `| Exploits Mitigated | **${mitigatedCount} / ${totalCount}** |`,
    summary
      ? `| Adversarial Loop | **${summary.totalTurns} turns** (${summary.totalTokens.toLocaleString()} tokens) in **${(summary.totalElapsedMs / 1000).toFixed(2)}s** |`
      : `| Engine | Fireworks Nexus (\`${modelsDisplay}\`) |`,
    summary
      ? `| Fireworks Speed | **${summary.peakAgentTokPerSec.toLocaleString()} tok/s** peak (**${summary.speedupFactor}x** vs 48 tok/s baseline) |`
      : "",
    summary ? `| Routed Models | \`${modelsDisplay}\` |` : "",
    ``,
  ].filter((l) => l !== "");

  if (allFindings.length > 0) {
    lines.push(`### Confirmed Red-Team Exploits & Phase 3 Verification`);
    lines.push(``);
    lines.push(`| Severity | Vulnerability | CWE | Lines | Phase 3 Re-Attack |`);
    lines.push(`| --- | --- | --- | --- | --- |`);
    for (const { finding, verdict } of allFindings) {
      const verdictTag =
        verdict === "mitigated"
          ? "MITIGATED"
          : verdict === "still_vulnerable"
            ? "STILL OPEN"
            : "PENDING";
      lines.push(
        `| **${finding.severity.toUpperCase()}** | ${finding.title} | \`${finding.cwe}\` | L${finding.lineStart}–${finding.lineEnd} | \`${verdictTag}\` |`
      );
    }
    lines.push(``);

    lines.push(`<details>`);
    lines.push(`<summary>View Red-Team Exploit PoCs & Re-Attack Proof (${allFindings.length})</summary>`);
    lines.push(``);
    for (const { finding, verifyReason } of allFindings) {
      lines.push(
        `#### [${finding.severity.toUpperCase()}] ${finding.title} (\`${finding.cwe}\`, L${finding.lineStart}–${finding.lineEnd})`
      );
      lines.push(`- **Root Cause:** ${finding.summary}`);
      lines.push(`- **Impact:** ${finding.impact}`);
      if (finding.exploitPayload) {
        lines.push(`- **Exploit PoC:**`);
        lines.push("```text");
        lines.push(finding.exploitPayload);
        lines.push("```");
      }
      if (verifyReason) {
        lines.push(`- **Phase 3 Re-Attack Result:** ${verifyReason}`);
      }
      lines.push(``);
    }
    lines.push(`</details>`);
    lines.push(``);
  }

  if (bluePatch.patchedCode) {
    lines.push(`### Blue-Team Self-Healing Patch`);
    lines.push(``);
    if (bluePatch.summary) {
      lines.push(bluePatch.summary);
      lines.push(``);
    }
    if (bluePatch.securityChanges.length > 0) {
      for (const change of bluePatch.securityChanges) {
        lines.push(`- ${change}`);
      }
      lines.push(``);
    }

    const patch = createTwoFilesPatch(
      `a/${filename}`,
      `b/${filename}`,
      originalCode,
      bluePatch.patchedCode,
      "vulnerable",
      "hardened"
    );

    lines.push(`<details open>`);
    lines.push(`<summary>Unified Security Diff for <code>${filename}</code></summary>`);
    lines.push(``);
    lines.push("```diff");
    lines.push(patch.trimEnd());
    lines.push("```");
    lines.push(`</details>`);
    lines.push(``);
  }

  if (bluePatch.regressionTests) {
    lines.push(`<details>`);
    lines.push(`<summary>Generated Security Regression Tests</summary>`);
    lines.push(``);
    lines.push(`\`\`\`${language}`);
    lines.push(bluePatch.regressionTests.trimEnd());
    lines.push("```");
    lines.push(`</details>`);
    lines.push(``);
  }

  lines.push(`---`);
  lines.push(`*Generated live by **RedTeam Arena** on Fireworks Nexus.*`);

  return lines.join("\n");
}
