# RedTeam Arena

**Live Red vs. Blue adversarial code security sandbox — 4 parallel Red-Team exploit agents, Blue-Team self-healing patch + diff + regression tests, and automated Phase 3 re-attack verification in seconds on Fireworks Nexus.**

Built for the **Fireworks Ultra-fast Buildathon** (Indie Track — Open-weight only).

## The Problem
Indie builders and small engineering teams ship API routes, payment flows, and LLM tool handlers without dedicated penetration testers. Traditional static analysis tools bury developers in false positives and never prove whether a vulnerability is truly exploitable or whether a fix actually blocks the attack.

Running a genuine closed-loop adversarial cycle (4 specialist attackers -> concrete exploit PoCs -> hardened patch + regression tests -> parallel re-attack verification) requires 8+ LLM turns and 8,000–12,000 tokens — **2–4 minutes** on standard sequential 48 tok/s inference, breaking developer flow.

## How Fireworks Nexus Powers RedTeam Arena
- **4-Agent Parallel Red-Team Swarm**: Fires `INJ-01` (Injection & Query), `AUTH-02` (Auth & Access), `LOG-03` (Logic & Race), and `BND-04` (Boundary & AI) concurrently via OpenAI-compatible streaming to `https://api.fireworks.ai/inference/v1` (`model: "auto"` / Fireworks Ultra-Fast open-weight routers).
- **Real-Time Arena Scoreboard & Dual-Track Speed Race**: Compares live Fireworks parallel throughput (up to **1,600–1,700+ tok/s**, **~6–8s** end-to-end) side-by-side against a mathematically grounded sequential 48 tok/s baseline on the exact same token count, while surfacing dynamically routed model IDs and TTFT.
- **Closed-Loop Self-Healing & Re-Attack Proof**: `BLUE-01` streams a drop-in hardened replacement, unified line-by-line diff, and security regression tests; Red-Team specialists then replay their exact Round 1 exploits against the patched code to verify mitigation (`5/5 verified mitigated`).

## Key Capabilities
- **3-Wing Tactical Arena Scoreboard**: Red Corner breach counter & unit status chips, Center Fireworks speed race & model telemetry, Blue Corner mitigation score & deliverables.
- **Tactical Unit Dock**: Focus any individual specialist (`INJ-01`, `AUTH-02`, `LOG-03`, `BND-04`, `BLUE-01`) or inspect the full swarm simultaneously.
- **Public GitHub File & PR Import**: Pull real files or Pull Request changes from `github.com` / `raw.githubusercontent.com` directly into the workbench (strict host allowlist prevents SSRF).
- **One-Click Developer Deliverables**: Copy GitHub-Flavored Markdown **PR Security Review**, copy unified diff, download hardened source file, copy regression tests, or export a full Markdown audit report.

## Quick Start

```bash
npm install
cp .env.example .env.local
# Add FIREWORKS_API_KEY=fw_... in .env.local
npm run dev
```

Open http://localhost:3000. You can also enter a temporary Fireworks API key in the in-app **Nexus Settings** modal (stored only in browser `sessionStorage`) or click **Demo** to preview the 3-phase flow without using API credits.

## Deployment (Vercel)
1. Push this repository to GitHub.
2. Import the repository at https://vercel.com/new.
3. Add environment variables in Vercel Project Settings:
   - `FIREWORKS_API_KEY` = your Fireworks API key (`fw_...`)
   - `FIREWORKS_BASE_URL` = `https://api.fireworks.ai/inference/v1`
   - `FIREWORKS_DEFAULT_MODEL` = `auto` (or `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast`)
4. Deploy!
