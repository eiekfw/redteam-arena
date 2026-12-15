import { NextRequest, NextResponse } from "next/server";

const ALLOWED_GITHUB_HOSTS = new Set([
  "github.com",
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
]);

function guessLanguage(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    ts: "typescript",
    tsx: "typescript",
    js: "javascript",
    jsx: "javascript",
    py: "python",
    go: "go",
    rs: "rust",
    rb: "ruby",
    php: "php",
    java: "java",
    cs: "csharp",
    sql: "sql",
    sol: "solidity",
    sh: "bash",
  };
  return map[ext] || "typescript";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string };
    const rawUrl = (body.url || "").trim();
    if (!rawUrl) {
      return NextResponse.json({ error: "Enter a GitHub file or Pull Request URL." }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return NextResponse.json({ error: "URL format is invalid." }, { status: 400 });
    }

    if (parsed.protocol !== "https:" || !ALLOWED_GITHUB_HOSTS.has(parsed.hostname)) {
      return NextResponse.json(
        {
          error:
            "Only HTTPS URLs on github.com or raw.githubusercontent.com are permitted.",
        },
        { status: 400 }
      );
    }

    // Handle GitHub Pull Request URLs: https://github.com/{owner}/{repo}/pull/{number}
    const prMatch = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
    if (parsed.hostname === "github.com" && prMatch) {
      const [, owner, repo, prNumber] = prMatch;
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/files?per_page=10`;
      const prRes = await fetch(apiUrl, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "RedTeam-Arena-Buildathon",
        },
      });

      if (!prRes.ok) {
        return NextResponse.json(
          { error: `GitHub API returned HTTP ${prRes.status} for this Pull Request.` },
          { status: 502 }
        );
      }

      const files = (await prRes.json()) as Array<{
        filename: string;
        patch?: string;
        raw_url?: string;
      }>;
      const firstCodeFile = files.find((f) => f.raw_url || f.patch);
      if (!firstCodeFile) {
        return NextResponse.json(
          { error: "No inspectable source files found in that Pull Request." },
          { status: 404 }
        );
      }

      let code = firstCodeFile.patch || "";
      if (firstCodeFile.raw_url && firstCodeFile.raw_url.startsWith("https://github.com/")) {
        const rawRes = await fetch(firstCodeFile.raw_url, {
          headers: { "User-Agent": "RedTeam-Arena-Buildathon" },
        });
        if (rawRes.ok) {
          code = await rawRes.text();
        }
      }

      const clipped = code.slice(0, 14000);
      return NextResponse.json({
        filename: firstCodeFile.filename,
        language: guessLanguage(firstCodeFile.filename),
        code: clipped,
        sourceLabel: `${owner}/${repo}#${prNumber}`,
      });
    }

    // Handle GitHub blob URLs -> convert to raw.githubusercontent.com
    let fetchTarget = parsed.toString();
    let filename = parsed.pathname.split("/").pop() || "snippet.ts";

    const blobMatch = parsed.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
    if (parsed.hostname === "github.com" && blobMatch) {
      const [, owner, repo, branch, filePath] = blobMatch;
      fetchTarget = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
      filename = filePath;
    }

    const res = await fetch(fetchTarget, {
      headers: { "User-Agent": "RedTeam-Arena-Buildathon" },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Could not fetch file from GitHub (HTTP ${res.status}). Make sure the repo is public.` },
        { status: 502 }
      );
    }

    const text = await res.text();
    if (!text.trim()) {
      return NextResponse.json({ error: "Fetched file is empty." }, { status: 400 });
    }

    return NextResponse.json({
      filename,
      language: guessLanguage(filename),
      code: text.slice(0, 14000),
      sourceLabel: parsed.hostname,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import GitHub source." },
      { status: 500 }
    );
  }
}
