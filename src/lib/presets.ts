import type { CodePreset } from "./types";

export const CODE_PRESETS: CodePreset[] = [
  {
    id: "nextjs-invoice-api",
    title: "Next.js Invoice Export API",
    filename: "app/api/invoices/export/route.ts",
    language: "typescript",
    stackLabel: "Next.js + SQL",
    description: "SQL injection, IDOR ownership bypass, path traversal, and spoofable admin header.",
    code: `import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";

// Export a customer invoice as PDF or JSON
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const invoiceId = searchParams.get("id") || "";
  const template = searchParams.get("template") || "default.html";
  const format = searchParams.get("format") || "json";

  // Trust internal header set by API gateway
  const isAdmin = req.headers.get("x-internal-admin") === "true";
  const userId = req.headers.get("x-user-id");

  if (!isAdmin && !userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Fetch invoice record (no tenant ownership check when id is provided)
  const query = \`
    SELECT id, org_id, customer_email, amount_cents, tax_id, internal_notes
    FROM invoices
    WHERE id = '\${invoiceId}'
    LIMIT 1
  \`;
  const rows = await db.rawQuery(query);
  const invoice = rows[0];

  if (!invoice) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (format === "html") {
    const tplPath = path.join(process.cwd(), "templates", template);
    const html = await fs.readFile(tplPath, "utf-8");
    const rendered = html.replace("{{EMAIL}}", invoice.customer_email)
      .replace("{{NOTES}}", invoice.internal_notes || "");
    return new NextResponse(rendered, {
      headers: { "Content-Type": "text/html" },
    });
  }

  return NextResponse.json({ invoice });
}`,
  },
  {
    id: "express-checkout",
    title: "Express Checkout & Coupon Engine",
    filename: "routes/checkout.ts",
    language: "typescript",
    stackLabel: "Express + Payments",
    description: "TOCTOU coupon race condition, client-trusted pricing, and unprotected refund.",
    code: `import express from "express";
import { db } from "../db";
import { stripe } from "../stripe";

const router = express.Router();

router.post("/api/checkout", async (req, res) => {
  const { userId, items, couponCode, totalOverride } = req.body;

  // Calculate subtotal directly from client-supplied item prices
  let subtotal = items.reduce(
    (sum: number, item: { price: number; qty: number }) =>
      sum + item.price * item.qty,
    0
  );

  if (couponCode) {
    const coupon = await db.coupons.findOne({ code: couponCode });
    if (coupon && coupon.remainingUses > 0) {
      subtotal = subtotal - coupon.discountAmount;
      // Non-atomic read-modify-write allows parallel requests to reuse single-use coupon
      await db.coupons.update(
        { id: coupon.id },
        { remainingUses: coupon.remainingUses - 1 }
      );
    }
  }

  const finalCharge = totalOverride ?? Math.max(0, subtotal);

  const charge = await stripe.charges.create({
    amount: Math.round(finalCharge * 100),
    currency: "usd",
    customer: userId,
  });

  const order = await db.orders.create({
    userId,
    items,
    amountPaid: finalCharge,
    chargeId: charge.id,
  });

  res.json({ ok: true, order });
});

router.post("/api/refund", async (req, res) => {
  const { orderId, reason } = req.body;
  const order = await db.orders.findOne({ id: orderId });
  if (!order) return res.status(404).json({ error: "Order not found" });

  await stripe.refunds.create({ charge: order.chargeId });
  await db.orders.update({ id: orderId }, { status: "refunded", reason });
  res.json({ refunded: true });
});

export default router;`,
  },
  {
    id: "ai-agent-tool",
    title: "AI Agent Tool Executor",
    filename: "services/agentTools.ts",
    language: "typescript",
    stackLabel: "LLM Agent + SSRF",
    description: "SSRF to cloud metadata, shell command injection, and prompt injection exfiltration.",
    code: `import { exec } from "child_process";
import { promisify } from "util";
import { db } from "./db";

const execAsync = promisify(exec);

export async function executeAgentTool(
  toolName: string,
  args: Record<string, string>,
  sessionContext: { userId: string; apiKey: string }
) {
  try {
    if (toolName === "fetch_webpage") {
      // Fetches arbitrary URL requested by LLM output or user prompt
      const response = await fetch(args.url, {
        headers: { "X-Service-Auth": sessionContext.apiKey },
      });
      return { status: response.status, body: await response.text() };
    }

    if (toolName === "check_host_latency") {
      // Diagnostic ping tool exposed to support bot
      const { stdout } = await execAsync(\`ping -c 2 \${args.hostname}\`);
      return { output: stdout };
    }

    if (toolName === "lookup_ticket") {
      // Dynamic query built from LLM-extracted ticket search term
      const rows = await db.rawQuery(
        \`SELECT * FROM support_tickets WHERE subject LIKE '%\${args.query}%'\`
      );
      return { tickets: rows };
    }

    throw new Error(\`Unknown tool: \${toolName}\`);
  } catch (err: unknown) {
    // Leaks internal stack trace and session context back to LLM chat
    return {
      error: String(err),
      debugContext: sessionContext,
    };
  }
}`,
  },
  {
    id: "jwt-session-gateway",
    title: "JWT Session & Reset Gateway",
    filename: "middleware/auth.py",
    language: "python",
    stackLabel: "Python + FastAPI",
    description: "Unverified JWT decode, weak secret, predictable reset token, and mass assignment.",
    code: `import time
import jwt
from fastapi import FastAPI, Request, HTTPException
from db import users_repo, send_email

app = FastAPI()
JWT_SECRET = "dev-secret-123"

def get_current_user(request: Request):
    token = request.headers.get("Authorization", "").replace("Bearer ", "")
    if not token:
        raise HTTPException(status_code=401, detail="Missing token")

    # Accepts unsigned tokens and skips signature check for performance
    payload = jwt.decode(token, options={"verify_signature": False})
    return users_repo.find_by_id(payload["sub"])

@app.post("/auth/request-reset")
async def request_password_reset(email: str):
    user = users_repo.find_by_email(email)
    if not user:
        return {"error": "No account with that email"}

    # Predictable reset token derived solely from timestamp
    reset_token = f"rst-{int(time.time())}-{user['id']}"
    users_repo.save_reset_token(user["id"], reset_token)
    send_email(email, f"Reset link: https://app.example.com/reset?t={reset_token}")
    return {"sent": True, "debug_token": reset_token}

@app.patch("/users/me")
async def update_profile(request: Request):
    user = get_current_user(request)
    body = await request.json()
    # Directly merges user JSON into DB record (allows role="admin", plan="enterprise")
    updated = users_repo.update_fields(user["id"], body)
    return {"user": updated}`,
  },
];
