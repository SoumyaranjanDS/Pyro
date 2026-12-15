import dotenv from "dotenv";
import { Pinecone } from "@pinecone-database/pinecone";

dotenv.config();

if (!process.env.PINECONE_API_KEY) {
  throw new Error("Missing PINECONE_API_KEY in environment variables.");
}

const indexName = process.env.PINECONE_INDEX || "know-about-me";
const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });

const { indexes = [] } = await pc.listIndexes();
const exists = indexes.some((idx) => idx.name === indexName);

if (exists) {
  console.log(`Index "${indexName}" already exists.`);
} else {
  await pc.createIndex({
    name: indexName,
    dimension: 1024,
    metric: "cosine",
    spec: { serverless: { cloud: "aws", region: "us-east-1" } },
    waitUntilReady: true,
  });
  console.log(`Index "${indexName}" created.`);
}
