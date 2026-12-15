import { NextResponse } from "next/server";
import {
  DEFAULT_FIREWORKS_BASE_URL,
  DEFAULT_FIREWORKS_MODEL,
} from "@/lib/fireworks";

export async function GET() {
  const hasServerKey = Boolean(
    process.env.FIREWORKS_API_KEY &&
      process.env.FIREWORKS_API_KEY.trim() !== "" &&
      process.env.FIREWORKS_API_KEY !== "fw_your_api_key_here"
  );

  return NextResponse.json({
    hasServerKey,
    defaultModel: process.env.FIREWORKS_DEFAULT_MODEL || DEFAULT_FIREWORKS_MODEL,
    baseUrl: process.env.FIREWORKS_BASE_URL || DEFAULT_FIREWORKS_BASE_URL,
  });
}
