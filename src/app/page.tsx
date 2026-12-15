import { ArenaWorkbench } from "@/components/ArenaWorkbench";
import { DEFAULT_FIREWORKS_MODEL } from "@/lib/fireworks";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const hasServerKey = Boolean(
    process.env.FIREWORKS_API_KEY &&
      process.env.FIREWORKS_API_KEY.trim() !== "" &&
      process.env.FIREWORKS_API_KEY !== "fw_your_api_key_here"
  );

  const defaultModel = process.env.FIREWORKS_DEFAULT_MODEL || DEFAULT_FIREWORKS_MODEL;

  return (
    <ArenaWorkbench
      initialHasServerKey={hasServerKey}
      initialDefaultModel={defaultModel}
    />
  );
}
