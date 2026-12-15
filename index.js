import { getLlmResponse } from "./src/llm.js";
import { getVectorStore } from "./src/pinecone.js";

const question =
  process.argv.slice(2).join(" ") ||
  "can you tell me a bit about soumyaranjan sahoo and all the projects he did";

const vectorStore = await getVectorStore();
const results = await vectorStore.similaritySearch(question, 20);

if (results.length === 0) {
  console.log("I do not know");
  process.exit(0);
}

const context = results.map((doc) => doc.pageContent).join("\n\n");

const prompt = `Answer the question using only the following context.
If the answer is not in the context, just say 'I do not know'.

Context:
${context}

Question: ${question}`;

const response = await getLlmResponse(prompt);
console.log(response.content);
