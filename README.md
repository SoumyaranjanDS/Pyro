<p align="center">
  <img src="assets/logo.svg" alt="Pyro RAG Chatbot Logo" width="110" height="110" />
</p>

<h1 align="center">Pyro — Portfolio RAG Chatbot API</h1>

<p align="center">
  The Express + LangChain + Pinecone + Groq backend powering <strong>Pyro</strong>, an AI portfolio assistant with multi-model fallback, in-memory response caching, and spicy off-topic roasts.
</p>

---

## Overview

**Pyro** (`RAG__Bot`) powers the interactive AI assistant on Soumyaranjan Sahoo's portfolio. It combines:
- **Vector Retrieval**: Embeds visitor questions with Pinecone's `multilingual-e5-large` (`1024` dims) and searches the `know-about-me` namespace (`k=8`), backed by a curated context block of all 8 featured portfolio projects.
- **Automatic Multi-Model Fallback**: Calls Groq models in order (`qwen/qwen3.8-27b` → `openai/gpt-oss-20b` → `openai/gpt-oss-120b`), immediately switching to the next model on `429` rate limits or transient errors.
- **Performance & Safety**: Caches the Pinecone vector store singleton, pre-warms starter questions on startup, caches standalone answers for 30 minutes, and enforces per-IP rate limiting (`trust proxy` enabled for hosting behind reverse proxies).

---

## Architecture

```mermaid
flowchart LR
    Client["Portfolio Frontend (Pyro UI)"] -->|POST /api/chat| API["Express API (server.js)"]
    API -->|Cache Hit| Client
    API -->|Cache Miss| RAG["RAG Engine (src/rag.js)"]
    RAG -->|similaritySearch k=8| Pinecone["Pinecone Index (know-about-me)"]
    Pinecone --> RAG
    RAG -->|Primary -> Fallback Chain| Groq["Groq LLMs (src/llm.js)"]
    Groq --> API
```

---

## Project Structure

```text
RAG-chatBot/
├── assets/
│   └── logo.svg            # Pyro mascot SVG logo
├── data/
│   └── my_details.pdf      # Source knowledge base PDF
├── src/
│   ├── createIndex.js      # Creates the 1024-dim cosine Pinecone index if missing
│   ├── pinecone.js         # Pinecone client, embeddings, namespace & vector store helper
│   ├── ingest.js           # Loads, chunks, embeds, and upserts PDF into Pinecone
│   ├── llm.js              # ChatGroq client with automatic multi-model fallback
│   ├── rag.js              # Pyro RAG engine, answer cache, warmup & chad-roast prompt
│   └── ask.js              # Standalone direct-LLM scratch script
├── server.js               # Express API server (/api/chat, /api/health, CORS, rate limit)
├── index.js                # CLI RAG entry point
├── response.txt            # Sample CLI question & grounded response
├── .env.example            # Environment variable template
├── .gitignore              # Git ignore rules
└── package.json            # Dependencies and npm scripts
```

---

## Setup & Installation

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and add your keys:
```bash
cp .env.example .env
```

| Variable | Description |
| :--- | :--- |
| `GROQ_API_KEY` | Groq API key for `ChatGroq` |
| `GROQ_MODELS` | Comma-separated fallback chain (e.g. `qwen/qwen3.8-27b,openai/gpt-oss-20b,openai/gpt-oss-120b`) |
| `PINECONE_API_KEY` | Pinecone API key for vector DB & `PineconeEmbeddings` |
| `PINECONE_INDEX` | Pinecone index name (defaults to `know-about-me`) |
| `PORT` | HTTP server port (defaults to `3001`) |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins |

### 3. Create index & ingest PDF (if setting up fresh)
```bash
npm run create-index
npm run ingest
```

---

## Running the API Server

```bash
# Production
npm run server

# Development (auto-reload)
npm run dev
```

### Endpoints

#### `GET /api/health`
Returns service health:
```json
{ "ok": true, "service": "portfolio-rag-api" }
```

#### `POST /api/chat`
Request body:
```json
{
  "question": "What projects has Soumyaranjan built?",
  "history": []
}
```
Response:
```json
{
  "answer": "..."
}
```
- **Validation**: Rejects empty questions or questions over `500` characters (`400`).
- **Rate Limiting**: `25` requests/minute per client IP (`429`), with `app.set("trust proxy", 1)` for production reverse proxies.
