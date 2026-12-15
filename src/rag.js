import { getVectorStore } from "./pinecone.js";
import { getLlmResponse } from "./llm.js";

let vectorStorePromise = null;

// In-memory TTL cache for standalone questions (30 min TTL, max 100 entries)
const answerCache = new Map();
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_SIZE = 100;

const PORTFOLIO_PROJECTS_CONTEXT = `
Portfolio Projects Reference (All 8 Featured Projects by Soumyaranjan Sahoo):
1. Bangalore Rapids (B2B/B2C Logistics & Courier Platform): Multi-role courier and logistics platform with JWT/RBAC security, automated dispatch workflows, real-time driver tracking, geospatial queries for 1-to-1 parcel deliveries, Stripe payments, ACID transactions, Docker containerization, and CI/CD pipelines (cut deployment cycle times by 40%). Stack: MongoDB, Express.js, React, Node.js, Socket.IO, Stripe, Docker, Geospatial. Live: https://bangalorerapid.online/
2. SOLITX (Scalable Distributed Social Platform): High-concurrency social platform engineered for 20K+ DAU scalability with secure auth, profiles, posts, interactions, real-time notifications, personalized feeds, optimized PostgreSQL transactions/indexing, AWS EC2, S3, CloudFront CDN, Load Balancing, and Redis. Stack: React, Node.js, Express.js, PostgreSQL, AWS EC2, AWS S3, CloudFront, Redis. Live: https://solitx.soumya.site | GitHub: https://github.com/SoumyaranjanDS/solitx
3. CRMISA (Pan-African Trade & Logistics Academy): International trade and customs compliance education portal with course catalog workflows, student certification pipelines, regional payment gateways, and responsive marketing architecture. Stack: React, Node.js, Express, Tailwind CSS, REST APIs, PostgreSQL. Live: https://crmisa.co.za/
4. Yoga Prana Fitness (Holistic Wellness & Fitness Portal): High-conversion marketing platform and web app for an integrated yoga, mindfulness, and fitness ecosystem with interactive class schedules, session reservations, trainer directories, and membership tiers. Stack: React, Tailwind CSS, REST APIs, SEO Optimization. Live: https://yogapranafitness.com/
5. Veda AI (AI-Assisted Healthcare Triage Platform): AI-assisted healthcare platform for symptom triage, private concerns, and doctor connection with patient/doctor dashboards, structured consultation workflows, and real-time notifications. Stack: React, Node.js, Express, MongoDB. Live: https://veda-ai-one-psi.vercel.app/
6. Nexus.sys (Job Finder Aggregator): Full-stack job aggregator using Python scraping to collect listings, REST APIs, pagination, filtering, and local bookmarking. Deployed on Render and Netlify. Stack: React, FastAPI, Python, Render, Netlify. Live: https://nexusys.netlify.app/
7. RetainQ (Customer Prediction System): Full-stack ML prediction platform with an interactive dashboard for customer churn risk, achieving 84.08% ROC AUC and 77.71% test accuracy using Logistic Regression. Stack: MongoDB, Express, React, Node.js, Logistic Regression. Live: https://retainq.netlify.app/
8. Aura (DSA Based Code Editor): High-performance algorithmic code editor focused on Data Structures and Algorithms, built to compile and execute complex logic with an immersive interface. Stack: React, Node.js, WebSockets, Monaco Editor. Live: https://auraeditor.netlify.app/
`;

const OFF_TOPIC_ROASTS = [
  "Bro really pulled up to an engineer's portfolio bot and asked THAT? My guy, I'm Pyro—I run on Soumyaranjan's code and architecture, not your random shower thoughts. Ask about his projects or keep scrolling.",
  "Respectfully, you have the entire internet in your pocket and you came to Soumya's RAG bot for this? Stick to asking about Bangalore Rapids, SOLITX, or his stack before I rate-limit you out of sheer embarrassment.",
  "Zero matches in the vector DB, because Soumya actually builds production systems instead of memorizing random trivia. Ask about his 10K-user microservices migration or go bother ChatGPT.",
];

const getRandomRoast = () =>
  OFF_TOPIC_ROASTS[Math.floor(Math.random() * OFF_TOPIC_ROASTS.length)];

const getCachedAnswer = (key) => {
  const entry = answerCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    answerCache.delete(key);
    return null;
  }
  return entry.value;
};

const setCachedAnswer = (key, value) => {
  if (answerCache.size >= CACHE_MAX_SIZE) {
    const oldestKey = answerCache.keys().next().value;
    answerCache.delete(oldestKey);
  }
  answerCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
};

/**
 * Returns a cached PineconeStore instance so we don't re-initialize per request.
 */
export const getCachedVectorStore = () => {
  if (!vectorStorePromise) {
    vectorStorePromise = getVectorStore().catch((err) => {
      vectorStorePromise = null;
      throw err;
    });
  }
  return vectorStorePromise;
};

const formatHistory = (history = []) => {
  if (!Array.isArray(history) || history.length === 0) return "";
  return history
    .slice(-6)
    .filter(
      (msg) =>
        msg &&
        (msg.role === "user" || msg.role === "assistant") &&
        typeof msg.content === "string" &&
        msg.content.trim().length > 0
    )
    .map(
      (msg) =>
        `${msg.role === "user" ? "Visitor" : "Assistant"}: ${msg.content.trim().slice(0, 300)}`
    )
    .join("\n");
};

/**
 * Runs similarity search against Pinecone and generates a grounded (or playfully witty off-topic) response.
 */
export const askPortfolioBot = async (question, history = []) => {
  const normalizedKey = question.toLowerCase().trim();
  const isStandalone = !Array.isArray(history) || history.length === 0;

  if (isStandalone) {
    const cached = getCachedAnswer(normalizedKey);
    if (cached) return cached;
  }

  const vectorStore = await getCachedVectorStore();

  const lastUserTurn = [...history]
    .reverse()
    .find((m) => m?.role === "user" && typeof m.content === "string");

  const searchQuery =
    question.split(/\s+/).length <= 5 && lastUserTurn
      ? `${lastUserTurn.content.slice(0, 150)} ${question}`
      : question;

  const results = await vectorStore.similaritySearch(searchQuery, 8);

  if (!results || results.length === 0) {
    return { answer: getRandomRoast(), sourcesCount: 0 };
  }

  const context = `${results.map((doc) => doc.pageContent).join("\n\n")}\n\n${PORTFOLIO_PROJECTS_CONTEXT}`;
  const recentHistory = formatHistory(history);

  const prompt = `You are Pyro, Soumyaranjan Sahoo's AI Portfolio Assistant. You carry Soumya's exact energy: sharp, confident, unfiltered chad humor, zero corporate cringe.

Rules:
1. For any question about Soumyaranjan Sahoo (his background, skills, projects, internship, education, personality, or contact details), answer accurately and crisply using ONLY the provided Context. Never invent facts about him—just deliver them with sharp confidence and zero fluff.
2. Keep replies punchy and chat-friendly (short sentences or tight bullet points).
3. If the visitor asks ANYTHING that is not covered in the Context (missing personal trivia, random questions, recipes, gossip, or obscure details not in the docs):
   - NEVER say "I do not have context", "not mentioned in the context", "I don't have that information", or "I'm sorry."
   - Deliver a spicy, witty, unfiltered chad-style roast (1-3 punchy sentences) clowning them for digging for random stuff instead of asking about Soumya's actual builds (like Bangalore Rapids, SOLITX, Veda AI, RetainQ, or his microservices work).
   - Keep it clever, savage-funny, and clean (no slurs or hate speech).

Context:
${context}
${recentHistory ? `\nRecent Conversation:\n${recentHistory}\n` : ""}
Visitor Question: ${question}`;

  const response = await getLlmResponse(prompt);
  const answer =
    typeof response?.content === "string" && response.content.trim()
      ? response.content.trim()
      : getRandomRoast();

  const result = { answer, sourcesCount: results.length };
  if (isStandalone) {
    setCachedAnswer(normalizedKey, result);
  }
  return result;
};

/**
 * Pre-warms common starter questions in the background so initial clicks feel instant.
 */
export const warmupCommonQuestions = async () => {
  const starters = [
    "Who is Soumyaranjan Sahoo?",
    "What projects has he built?",
    "Tell me about his internship",
    "What is his tech stack?",
  ];
  await getCachedVectorStore();
  for (const q of starters) {
    await askPortfolioBot(q, []).catch(() => {});
  }
};
