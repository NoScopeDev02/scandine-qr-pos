import fs from "fs";

const envStr = fs.readFileSync(".env", "utf-8");
const match = envStr.match(/VITE_GEMINI_API_KEY=(.+)/);
if (!match) {
  console.error("No API key found");
  process.exit(1);
}

const apiKey = match[1].trim();

async function run() {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
  const data = await response.json();
  data.models.forEach(m => console.log(m.name, m.supportedGenerationMethods?.join(',')));
}

run();
