<p align="center">
  <img src="assets/logo.svg" alt="Personal RAG Knowledge Base Logo" width="110" height="110" />
</p>

<h1 align="center">Personal RAG Knowledge Base</h1>

<p align="center">
  A Retrieval-Augmented Generation (RAG) assistant built with <strong>Node.js</strong>, <strong>LangChain</strong>, <strong>Pinecone</strong>, and <strong>Groq</strong> to answer questions grounded strictly in a personal PDF knowledge base.
</p>

---

## Overview

Instead of relying on an LLM's general training memory—which can hallucinate or miss personal details—this project indexes a local PDF (`data/my_details.pdf`) into a Pinecone vector database and retrieves the most relevant chunks at query time. The retrieved context is then passed to a Groq-hosted LLM with strict instructions to answer **only** from that context (or reply `"I do not know"` if the answer isn't there).

---

## How It Works

```mermaid
flowchart LR
    subgraph Ingestion ["1. Ingestion (src/ingest.js)"]
        PDF["data/my_details.pdf"] --> Loader["PDFLoader"]
        Loader --> Splitter["RecursiveCharacterTextSplitter\n(500 chars, 100 overlap)"]
        Splitter --> Embed1["PineconeEmbeddings\n(multilingual-e5-large)"]
        Embed1 --> Store["Pinecone Index\n(namespace: know-about-me)"]
    end

    subgraph Query ["2. Query & Answer (index.js)"]
        Q["User Question"] --> Embed2["PineconeEmbeddings"]
        Embed2 --> Search["similaritySearch (top 20)"]
        Store --> Search
        Search --> Prompt["Grounded Prompt + Context"]
        Prompt --> LLM["ChatGroq\n(qwen/qwen3.8-27b, temp=0)"]
        LLM --> Ans["Final Answer"]
    end
```

---

## Project Structure

```text
GenAI/
├── assets/
│   └── logo.svg            # Project SVG logo
├── data/
│   └── my_details.pdf      # Source knowledge base PDF
├── src/
│   ├── createIndex.js      # Creates the 1024-dim cosine Pinecone index if missing
│   ├── pinecone.js         # Pinecone client, embeddings, namespace & vector store helper
│   ├── ingest.js           # Loads, chunks, embeds, and upserts PDF into Pinecone
│   ├── llm.js              # ChatGroq LLM configuration and helper
│   └── ask.js              # Standalone direct-LLM scratch script (no RAG)
├── index.js                # Main RAG CLI entry point
├── response.txt            # Sample question and grounded RAG response output
├── .env.example            # Template for required environment variables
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
Copy `.env.example` to `.env` and fill in your API keys:
```bash
cp .env.example .env
```
| Variable | Description |
| :--- | :--- |
| `GROQ_API_KEY` | API key for Groq (`ChatGroq` in `src/llm.js`) |
| `PINECONE_API_KEY` | API key for Pinecone vector DB & `PineconeEmbeddings` |
| `PINECONE_INDEX` | Pinecone index name (defaults to `know-about-me`) |

### 3. Create the Pinecone index
```bash
npm run create-index
```
Creates a serverless AWS (`us-east-1`) index with `dimension: 1024` and `metric: "cosine"` if it does not already exist.

### 4. Ingest the PDF
```bash
npm run ingest
```
Loads `data/my_details.pdf`, splits it into overlapping 500-character chunks (`chunkOverlap: 100`), generates embeddings with `multilingual-e5-large`, and stores them in the `know-about-me` namespace.

---

## Usage

Run the default query:
```bash
npm start
```

Or pass any custom question as a CLI argument:
```bash
node index.js "What projects has Soumyaranjan Sahoo built?"
```

---

## Question & `response.txt` Context

`response.txt` captures a real end-to-end run of the RAG pipeline:

- **Question asked:**
  > *"can you tell me a bit about soumyaranjan sahoo and all the projects he did"*
- **What happens behind the scenes:**
  1. `index.js` embeds the question using `multilingual-e5-large`.
  2. `similaritySearch(question, 20)` retrieves the top 20 matching chunks from the `know-about-me` namespace in Pinecone.
  3. Those chunks are joined into a `Context:` block inside a strict prompt (`temperature: 0`) so `qwen/qwen3.8-27b` summarizes only verified details from `data/my_details.pdf`.
- **Recorded output in [`response.txt`](response.txt):**
  Includes a structured overview of Soumyaranjan Sahoo's background, MERN/Python/AI-ML stack, Infotattva internship, and projects (*Bangalore Rapid*, *SOLITX*, *Personal RAG Pipeline*, and *Personal AI Knowledge Base*)—all grounded directly in the PDF.

---

## Tech Stack & Configuration

| Component | Choice | Details |
| :--- | :--- | :--- |
| **Runtime** | Node.js | ES Modules (`"type": "module"`) |
| **Orchestration** | LangChain | `@langchain/core`, `@langchain/community`, `@langchain/textsplitters` |
| **Embeddings** | Pinecone | `multilingual-e5-large` (`1024` dimensions) |
| **Vector Database** | Pinecone | Serverless (`aws` / `us-east-1`), `cosine` metric, namespace `know-about-me` |
| **LLM** | Groq | `qwen/qwen3.8-27b` (`temperature: 0`) |
| **PDF Parser** | `pdf-parse` | Used via LangChain `PDFLoader` |
