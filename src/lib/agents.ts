import type { AgentId, AgentMeta, AttackFinding, Severity } from "./types";

export const RED_AGENTS: AgentMeta[] = [
  {
    id: "injection",
    code: "INJ-01",
    name: "Injection & Query",
    focus: "SQLi, NoSQLi, Command Injection, Code Execution",
    shortDesc: "Hunts unsanitized queries, shell interpolation, and parser escapes.",
  },
  {
    id: "auth",
    code: "AUTH-02",
    name: "Auth & Access",
    focus: "IDOR, Broken Auth, Header Spoofing, Privilege Escalation",
    shortDesc: "Probes missing ownership checks, spoofable headers, and weak tokens.",
  },
  {
    id: "logic",
    code: "LOG-03",
    name: "Logic & Race",
    focus: "TOCTOU Races, Price Tampering, Replay, Mass Assignment",
    shortDesc: "Targets non-atomic state updates, client trust, and business invariants.",
  },
  {
    id: "boundary",
    code: "BND-04",
    name: "Boundary & AI",
    focus: "SSRF, Path Traversal, XSS, Secret Leakage, Prompt Injection",
    shortDesc: "Attacks external fetch sinks, file paths, HTML sinks, and secret leaks.",
  },
];

export function numberCodeLines(code: string): string {
  return code
    .split("\n")
    .map((line, idx) => `${String(idx + 1).padStart(3, " ")} | ${line}`)
    .join("\n");
}

export function buildRedTeamPrompt(agent: AgentMeta, filename: string, code: string): {
  system: string;
  user: string;
} {
  const system = `You are ${agent.code} (${agent.name}), an elite offensive red-team security specialist focusing strictly on: ${agent.focus}.
Analyze the provided source code with precision. Report ONLY concrete, exploitable vulnerabilities within your specialty (at most 2 highest-impact findings). Do not invent bugs that are not present in the code.

Output strictly in this exact structured format (no markdown outer wrapper):
<<<STATUS>>>
BREACHED or CLEAR
<<<FINDINGS_JSON>>>
[
  {
    "title": "Short concrete vulnerability title",
    "severity": "critical|high|medium|low",
    "cwe": "CWE-XXX",
    "lineStart": 12,
    "lineEnd": 18,
    "summary": "One sharp sentence explaining the root cause.",
    "exploitPayload": "Concrete curl, HTTP request, or input payload that exploits this bug",
    "impact": "Concrete worst-case impact in 12 words or fewer."
  }
]
<<<END>>>

If there are no real vulnerabilities in your specialty, output CLEAR and an empty array []. Be concise and fast.`;

  const user = `Target file: ${filename}

Numbered source code:
${numberCodeLines(code)}`;

  return { system, user };
}

export function buildBlueTeamPrompt(
  filename: string,
  language: string,
  code: string,
  findings: AttackFinding[]
): { system: string; user: string } {
  const findingsSummary = findings
    .map(
      (f, idx) =>
        `${idx + 1}. [${f.severity.toUpperCase()} / ${f.cwe}] ${f.title} (lines ${f.lineStart}-${f.lineEnd})
   Root cause: ${f.summary}
   Red-Team PoC: ${f.exploitPayload}`
    )
    .join("\n\n");

  const system = `You are BLUE-01, a principal application security architect.
Your job is to produce a complete, production-grade hardened replacement for the vulnerable code that mitigates EVERY Red-Team finding without breaking legitimate functionality, plus concise regression security tests.

Output strictly using these exact section markers (do NOT wrap sections in extra markdown code fences):
<<<SUMMARY>>>
2 sentences summarizing the defensive hardening strategy.
<<<CHANGES>>>
- Concrete fix 1
- Concrete fix 2
- Concrete fix 3
<<<PATCHED_CODE>>>
<Complete, drop-in hardened source file in ${language}. Keep it realistic, clean, and syntactically valid.>
<<<REGRESSION_TESTS>>>
<Concise runnable security regression test suite verifying each Red-Team PoC is now rejected.>
<<<END>>>`;

  const user = `File: ${filename} (${language})

Confirmed Red-Team Exploits to Mitigate:
${findingsSummary}

Original Vulnerable Code:
${code}`;

  return { system, user };
}

export function buildVerifyPrompt(
  agent: AgentMeta,
  filename: string,
  findings: AttackFinding[],
  patchedCode: string
): { system: string; user: string } {
  const originalExploits = findings
    .map(
      (f) =>
        `- ${f.title} (${f.cwe}): ${f.summary}\n  Original PoC: ${f.exploitPayload}`
    )
    .join("\n");

  const system = `You are ${agent.code} (${agent.name}) performing Phase 3 Re-Attack Verification.
Attempt to replay your exact Round 1 exploits against the Blue-Team patched code.
Be strict and honest: return MITIGATED only if the patched code genuinely blocks the exploit vectors. Return STILL_VULNERABLE if any bypass remains.

Output strictly in this format:
<<<VERDICT>>>
MITIGATED or STILL_VULNERABLE
<<<REASON>>>
1-2 crisp sentences explaining what happened when the Round 1 PoC hit the patched code.
<<<END>>>`;

  const user = `File: ${filename}

Your Round 1 Exploits:
${originalExploits}

Blue-Team Patched Code:
${numberCodeLines(patchedCode)}`;

  return { system, user };
}

function normalizeSeverity(val: unknown): Exclude<Severity, "clear"> {
  const s = String(val || "medium").toLowerCase();
  if (s === "critical" || s === "high" || s === "medium" || s === "low") {
    return s;
  }
  return "medium";
}

export function parseRedTeamOutput(agentId: AgentId, raw: string): AttackFinding[] {
  const jsonSectionMatch = raw.match(/<<<FINDINGS_JSON>>>([\s\S]*?)(?:<<<END>>>|$)/i);
  const candidate = jsonSectionMatch ? jsonSectionMatch[1].trim() : raw.trim();

  // Extract first JSON array bracket block
  const arrayStart = candidate.indexOf("[");
  const arrayEnd = candidate.lastIndexOf("]");
  if (arrayStart === -1 || arrayEnd === -1 || arrayEnd <= arrayStart) {
    return [];
  }

  const jsonStr = candidate.slice(arrayStart, arrayEnd + 1);
  try {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object" && item.title)
      .slice(0, 2)
      .map((item, idx) => ({
        id: `${agentId}-${idx + 1}`,
        agentId,
        title: String(item.title).trim(),
        severity: normalizeSeverity(item.severity),
        cwe: String(item.cwe || "CWE-20").trim(),
        lineStart: Math.max(1, Number(item.lineStart) || 1),
        lineEnd: Math.max(1, Number(item.lineEnd) || Number(item.lineStart) || 1),
        summary: String(item.summary || "").trim(),
        exploitPayload: String(item.exploitPayload || "").trim(),
        impact: String(item.impact || "").trim(),
      }));
  } catch {
    return [];
  }
}

function stripOuterCodeFence(content: string): string {
  const trimmed = content.trim();
  const fenceMatch = trimmed.match(/^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```$/);
  return fenceMatch ? fenceMatch[1].trimEnd() : trimmed;
}

export function parseBlueTeamOutput(raw: string): {
  summary: string;
  securityChanges: string[];
  patchedCode: string;
  regressionTests: string;
} {
  const extract = (startTag: string, nextTags: string[]): string => {
    const startIdx = raw.indexOf(startTag);
    if (startIdx === -1) return "";
    const contentStart = startIdx + startTag.length;
    let endIdx = raw.length;
    for (const tag of nextTags) {
      const idx = raw.indexOf(tag, contentStart);
      if (idx !== -1 && idx < endIdx) {
        endIdx = idx;
      }
    }
    return raw.slice(contentStart, endIdx).trim();
  };

  const summary = extract("<<<SUMMARY>>>", [
    "<<<CHANGES>>>",
    "<<<PATCHED_CODE>>>",
    "<<<REGRESSION_TESTS>>>",
    "<<<END>>>",
  ]);

  const changesRaw = extract("<<<CHANGES>>>", [
    "<<<PATCHED_CODE>>>",
    "<<<REGRESSION_TESTS>>>",
    "<<<END>>>",
  ]);
  const securityChanges = changesRaw
    .split("\n")
    .map((l) =>
      l
        .replace(/^[-*•\d.)\s]+/, "")
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .trim()
    )
    .filter(Boolean);

  const patchedCode = stripOuterCodeFence(
    extract("<<<PATCHED_CODE>>>", ["<<<REGRESSION_TESTS>>>", "<<<END>>>"])
  );

  const regressionTests = stripOuterCodeFence(
    extract("<<<REGRESSION_TESTS>>>", ["<<<END>>>"])
  );

  return {
    summary: summary || "Hardened vulnerable sinks and enforced authorization invariants.",
    securityChanges,
    patchedCode,
    regressionTests,
  };
}

export function parseVerifyOutput(raw: string): {
  verdict: "mitigated" | "still_vulnerable";
  reason: string;
} {
  const verdictMatch = raw.match(/<<<VERDICT>>>([\s\S]*?)(?:<<<REASON>>>|<<<END>>>|$)/i);
  const verdictStr = (verdictMatch ? verdictMatch[1] : raw).toUpperCase();
  const isStillOpen = verdictStr.includes("STILL_VULNERABLE");

  const reasonMatch = raw.match(/<<<REASON>>>([\s\S]*?)(?:<<<END>>>|$)/i);
  const reason = reasonMatch
    ? reasonMatch[1].trim()
    : isStillOpen
      ? "Exploit payload still bypassed patched validation."
      : "Round 1 exploit payload was rejected by the patched implementation.";

  return {
    verdict: isStillOpen ? "still_vulnerable" : "mitigated",
    reason,
  };
}
