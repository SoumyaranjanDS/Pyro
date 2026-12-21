import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { askPortfolioBot, sanitizeInput, warmupCommonQuestions } from "./src/rag.js";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const MAX_QUESTION_LENGTH = 500;

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
  : [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "https://soumya.site",
      "https://www.soumya.site",
    ];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (curl, Postman, Vite proxy) or matching allowed origins / Vercel & Cloudflare Pages previews
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
        /^https:\/\/[a-z0-9-]+\.pages\.dev$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
  })
);

app.use(express.json({ limit: "16kb" }));

// Handle malformed JSON payloads cleanly
app.use((err, _req, res, next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  if (err?.message === "Not allowed by CORS") {
    return res.status(403).json({ error: "Origin not allowed." });
  }
  return next(err);
});

// Lightweight in-memory rate limiter (25 requests per minute per IP)
const rateLimitMap = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;

const rateLimiter = (req, res, next) => {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const record = rateLimitMap.get(ip);

  if (!record || now > record.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return next();
  }

  if (record.count >= RATE_MAX_REQUESTS) {
    return res.status(429).json({
      error: "Whoa, slow down! Even an AI needs a breather—try again in a minute.",
    });
  }

  record.count += 1;
  return next();
};

// Periodically prune expired rate-limit entries
setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of rateLimitMap.entries()) {
    if (now > record.resetAt) rateLimitMap.delete(ip);
  }
}, RATE_WINDOW_MS).unref();

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "portfolio-rag-api" });
});

app.post("/api/chat", rateLimiter, async (req, res) => {
  const rawQuestion = req.body?.question;
  const history = Array.isArray(req.body?.history) ? req.body.history : [];

  if (typeof rawQuestion !== "string" || rawQuestion.trim().length === 0) {
    return res.status(400).json({
      error: "Please type a question first—I'm good, but I can't read minds yet.",
    });
  }

  const question = sanitizeInput(rawQuestion);
  if (question.length === 0) {
    return res.status(400).json({
      error: "Please type a question first—I'm good, but I can't read minds yet.",
    });
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return res.status(400).json({
      error: `Keep your question under ${MAX_QUESTION_LENGTH} characters so I can answer it cleanly.`,
    });
  }

  try {
    const { answer } = await askPortfolioBot(question, history);
    return res.json({ answer });
  } catch (err) {
    console.error("Chat API error:", err?.message || err);
    const serverErrors = [
      "Pyro's backend just tripped over a wire—give it another shot!",
      "Looks like the API took a 2-second power nap. Try again!",
      "My vector brain had a brief glitch. Hit send one more time!",
    ];
    return res.status(500).json({
      error: serverErrors[Math.floor(Math.random() * serverErrors.length)],
    });
  }
});

if (!process.env.VERCEL) {
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Portfolio RAG API running on http://127.0.0.1:${PORT}`);
    // Warm up Pinecone vector store and starter questions in the background
    warmupCommonQuestions()
      .then(() => console.log("Pinecone vector store & starter cache warmed up."))
      .catch((err) => console.error("Vector store warmup failed:", err.message));
  });

  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

export default app;
