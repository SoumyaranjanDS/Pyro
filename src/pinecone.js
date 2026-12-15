import { Pinecone } from "@pinecone-database/pinecone";
import { PineconeEmbeddings, PineconeStore } from "@langchain/pinecone";
import dotenv from "dotenv";

dotenv.config();

if (!process.env.PINECONE_API_KEY) {
  throw new Error("Missing PINECONE_API_KEY in environment variables.");
}

const indexName = process.env.PINECONE_INDEX || "know-about-me";

export const embeddings = new PineconeEmbeddings({
  model: "multilingual-e5-large",
});

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});

export const pineconeIndex = pc.Index(indexName);

export const namespace = "know-about-me";

export const getVectorStore = () => {
  return PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    namespace,
  });
};
