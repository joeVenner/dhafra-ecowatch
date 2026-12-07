// Spike (b): which OpenAI model accepts our strict schema, how fast, and how sensible.
import OpenAI from "openai";
import { VISION_SYSTEM_PROMPT, visionUserText } from "@/lib/ai/prompts";
import { VISION_JSON_SCHEMA, visionAnalysisSchema } from "@/lib/ai/schemas";

const IMAGES: Record<string, string> = {
  balloon_tortoise:
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Balloon_trash_and_desert_tortoise_near_Live_Oak_%2824083372888%29.jpg/1280px-Balloon_trash_and_desert_tortoise_near_Live_Oak_%2824083372888%29.jpg",
  liwa_dune_control:
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Liwa_Desert_Dune.jpg/1280px-Liwa_Desert_Dune.jpg",
};

type Candidate = { model: string; effort?: "minimal" | "low" | "none" };
const CANDIDATES: Candidate[] = [
  { model: "gpt-4.1-mini" },
  { model: "gpt-5.4-mini", effort: "low" },
  { model: "gpt-5.4-nano", effort: "low" },
  { model: "gpt-5.5", effort: "low" },
];

const client = new OpenAI({ apiKey: process.env.AI_API_KEY, timeout: 60_000, maxRetries: 0 });

async function run(c: Candidate, name: string, url: string): Promise<void> {
  const t0 = Date.now();
  try {
    const res = await client.chat.completions.create({
      model: c.model,
      ...(c.effort ? { reasoning_effort: c.effort } : {}),
      messages: [
        { role: "system", content: VISION_SYSTEM_PROMPT },
        { role: "user", content: [{ type: "text", text: visionUserText("en") }, { type: "image_url", image_url: { url, detail: "high" } }] },
      ],
      response_format: { type: "json_schema", json_schema: { name: "waste_analysis", strict: true, schema: { ...VISION_JSON_SCHEMA } } },
    });
    const ms = Date.now() - t0;
    const parsed = visionAnalysisSchema.safeParse(JSON.parse(res.choices[0]?.message?.content ?? "null"));
    if (!parsed.success) {
      console.log(`${c.model.padEnd(14)} ${name.padEnd(18)} ${ms}ms  ZOD FAIL ${parsed.error.issues[0]?.message}`);
      return;
    }
    const a = parsed.data;
    console.log(
      `${c.model.padEnd(14)} ${name.padEnd(18)} ${String(ms).padStart(6)}ms in=${res.usage?.prompt_tokens} out=${res.usage?.completion_tokens}` +
        ` | waste=${a.waste_present} plaus=${a.plausibility} types=${a.waste_types.join(",")} amt=${a.amount} risk=${a.animal_risk} scene=${a.scene} conf=${a.confidence}` +
        ` boxes=${JSON.stringify(a.boxes.map((b) => [b.label, +b.x.toFixed(2), +b.y.toFixed(2), +b.w.toFixed(2), +b.h.toFixed(2)]))}` +
        `\n${"".padEnd(34)}reason_en="${a.reason_en}" | title_ar="${a.title_ar}"`,
    );
  } catch (e) {
    console.log(`${c.model.padEnd(14)} ${name.padEnd(18)} ERROR ${(e as Error).message.slice(0, 160)}`);
  }
}

for (const c of CANDIDATES) {
  await Promise.all(Object.entries(IMAGES).map(([n, u]) => run(c, n, u)));
}
