import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { PineconeStore } from "@langchain/pinecone";
import { embeddings, pineconeIndex, namespace } from "./pinecone.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pdfPath = path.resolve(__dirname, "../data/my_details.pdf");

// LOAD PDF
const loader = new PDFLoader(pdfPath);
const docs = await loader.load();
console.log(`Loaded ${docs.length} page(s) from ${pdfPath}`);

// CHUNK THE PDF
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,
  chunkOverlap: 100,
});

const chunks = await splitter.splitDocuments(docs);
console.log(`Split into ${chunks.length} chunk(s)`);

// EMBEDDINGS + STORE IN VECTOR DB
await PineconeStore.fromDocuments(chunks, embeddings, {
  pineconeIndex,
  namespace,
});

console.log(`Stored ${chunks.length} chunk(s) in Pinecone namespace "${namespace}"`);
