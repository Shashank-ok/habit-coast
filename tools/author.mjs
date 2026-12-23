import { writeFile, mkdir } from "node:fs/promises";
import { z } from "zod";
const key = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL;
if (!key || !model || !/^gemini-[a-z0-9.-]+$/.test(model))
  throw Error(
    "Configure an unbilled Gemini Free project key and eligible model locally.",
  );
const response = await fetch(
  "https://generativelanguage.googleapis.com/v1beta/models/" +
    model +
    ":generateContent",
  {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: "For fictional habit coaching examples, return a JSON object with keys timing, tired, forgot, busy, stretch. Each value is one gentle practical tip under 90 characters for that obstacle or goal. No medical advice. No personalized claims.",
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        maxOutputTokens: 1200,
      },
    }),
  },
);
if (!response.ok) throw Error("Generation stopped: " + response.status);
const data = await response.json();
const suggestions = z
  .record(
    z.enum(["timing", "tired", "forgot", "busy", "stretch"]),
    z.string().min(5).max(120),
  )
  .parse(JSON.parse(data.candidates[0].content.parts.at(-1).text));
await mkdir(".local", { recursive: true });
await writeFile(".local/review.json", JSON.stringify(suggestions, null, 2));
console.log(
  "Review .local/review.json before copying approved wording to src/coaching.json",
);
