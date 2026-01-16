import { GoogleGenerativeAI } from "@google/generative-ai";

// Put your API key here from Google AI Studio
const API_KEY = "AIzaSyBLjZE34T8xL3nwABjF2cCgZbD38470pOI";

const genAI = new GoogleGenerativeAI(API_KEY);

export async function explainAllocation(app, status, cutoff = 75) {

  const prompt = `
  You are a helpful university hostel officer.

  Student details:
  - Distance from campus: ${app.distance} km
  - Year: ${app.year}
  - Medical priority: ${app.medical}
  - Socio-economic: ${app.socioEconomic}
  - Final score: ${app.hpsScore}

  Cutoff score was around ${cutoff}.

  In 2 short sentences explain why the student was ${status}.
  Keep tone polite and transparent.
  `;

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (e) {
    console.log("Gemini error:", e);
    return "Demo explanation: Allocation based on priority score.";
  }
}
