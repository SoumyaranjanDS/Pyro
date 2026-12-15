import { getLlmResponse } from "./llm.js";

let question = "who is soumyaranjan sahoo and what are the projects he did";

const response = await getLlmResponse(question);

console.log(response);
