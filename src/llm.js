import { ChatGroq } from "@langchain/groq";
import dotenv from "dotenv";

dotenv.config();

if (!process.env.GROQ_API_KEY) {
  throw new Error("Missing GROQ_API_KEY in environment variables.");
}

const DEFAULT_MODELS = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
];

const configuredModels = process.env.GROQ_MODELS
  ? process.env.GROQ_MODELS.split(",").map((m) => m.trim()).filter(Boolean)
  : process.env.GROQ_MODEL
  ? [process.env.GROQ_MODEL.trim(), ...DEFAULT_MODELS.filter((m) => m !== process.env.GROQ_MODEL.trim())]
  : DEFAULT_MODELS;

const clients = configuredModels.map((model) => ({
  model,
  client: new ChatGroq({
    model,
    temperature: 0.45,
    maxRetries: 0,
    apiKey: process.env.GROQ_API_KEY,
  }),
}));

export const llm = clients[0].client;

/**
 * Invokes the primary Groq model and automatically falls back through backup models
 * on rate limits (429), permission errors, or transient failures.
 */
export const getLlmResponse = async (prompt) => {
  let lastError;

  for (const { model, client } of clients) {
    try {
      return await client.invoke(prompt);
    } catch (err) {
      lastError = err;
      console.warn(
        `[LLM Fallback] "${model}" failed (${err?.status || err?.code || err?.message}). Trying next model...`
      );
    }
  }

  throw lastError || new Error("All configured Groq models failed.");
};
