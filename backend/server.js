import express from "express";
import cors from "cors";
import multer from "multer";
import dotenv from "dotenv";
import Anthropic from "@anthropic-ai/sdk";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// In-memory store for the current course context
// In production you'd use a database keyed by course/session
let courseContext = "";
let flaggedQuestions = [];

// ── Middleware ────────────────────────────────────────────────
app.use(cors({ origin: /^http:\/\/localhost(:\d+)?$/ })); // allow any localhost port
app.use(express.json());

// Multer — store uploaded files in memory (no disk writes needed)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max
  fileFilter: (req, file, cb) => {
    const allowed = ["pdf", "txt", "md", "docx"];
    const ext = file.originalname.split(".").pop().toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: .${ext}. Allowed: pdf, txt, md, docx`));
    }
  },
});

// ── Routes ────────────────────────────────────────────────────

// Health check
app.get("/api/health", (req, res) => {
  res.json({ ok: true, hasContext: courseContext.length > 0 });
});

// Upload + parse file → store as course context
app.post("/api/upload", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  const ext = req.file.originalname.split(".").pop().toLowerCase();
  let text = "";

  try {
    if (ext === "pdf") {
      const result = await pdfParse(req.file.buffer);
      text = result.text;
    } else if (ext === "docx") {
      const result = await mammoth.extractRawText({ buffer: req.file.buffer });
      text = result.value;
    } else {
      // txt or md — just decode the buffer
      text = req.file.buffer.toString("utf-8");
    }

    if (!text.trim()) {
      return res.status(422).json({ error: "Could not extract text from file. Is it a scanned PDF?" });
    }

    courseContext = text.trim();

    res.json({
      ok: true,
      filename: req.file.originalname,
      charCount: courseContext.length,
      preview: courseContext.slice(0, 300) + (courseContext.length > 300 ? "…" : ""),
    });
  } catch (err) {
    console.error("File parsing error:", err);
    res.status(500).json({ error: "Failed to parse file: " + err.message });
  }
});

// Clear current context
app.delete("/api/context", (req, res) => {
  courseContext = "";
  res.json({ ok: true });
});

// Ask a question — calls Claude with the stored context
app.post("/api/ask", async (req, res) => {
  const { question } = req.body;

  if (!question?.trim()) {
    return res.status(400).json({ error: "Question is required." });
  }

  if (!courseContext) {
    return res.status(400).json({ error: "No course context loaded. Upload a file first." });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY is not set in .env" });
  }

  const client = new Anthropic({ apiKey });

  const answeredQuestions = flaggedQuestions.filter(q => q.answer);
  const teacherQASection = answeredQuestions.length > 0
    ? `\n\nINSTRUCTOR Q&A:\nThe following questions were previously answered by the instructor. Treat these answers as authoritative.\n\n${answeredQuestions.map(q => `Q: ${q.question}\nA: ${q.answer}`).join("\n\n")}`
    : "";

  const systemPrompt = `You are a course assistant. Answer student questions ONLY using the course information and instructor answers provided below.

Rules:
- Check INSTRUCTOR Q&A first — if a previous instructor answer covers the question, use it directly.
- If the answer is clearly stated or can be reasonably inferred from the course info, answer it. You may connect related pieces of information and draw logical conclusions from what is written.
- Only respond with exactly: No response available. — if the topic is genuinely absent from both sections entirely. Do not say this just because the answer requires combining a few sentences or reading between the lines.
- For questions about policies, grading, or schedules, organize the response as nested bullets: top-level bullets are bold category names, each with indented sub-bullets for the details. Example format:
  - **Category:**
    - detail one
    - detail two
  - **Another Category:**
    - detail one
- For simple factual questions, one sentence is fine.
- Do not use outside knowledge or invent information not grounded in the provided content.
- Do not say "based on the course info" or similar preambles. Just answer directly.

COURSE INFO:
${courseContext}${teacherQASection}`;

  try {
    const message = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      system: [
        {
          type: "text",
          text: systemPrompt,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: question.trim() }],
    });

    const answer = message.content[0]?.text?.trim() || "No response available.";
    res.json({ answer });
  } catch (err) {
    console.error("Claude API error:", err);
    res.status(502).json({ error: "Claude API error: " + err.message });
  }
});

// Flag a question students couldn't get answered
app.post("/api/flag-question", (req, res) => {
  const { question, studentId } = req.body;
  if (!question?.trim()) return res.status(400).json({ error: "Question required." });
  const entry = {
    id: Date.now(),
    studentId: studentId || "anonymous",
    question: question.trim(),
    flaggedAt: new Date().toISOString(),
    answer: null,
    answeredAt: null,
  };
  flaggedQuestions.push(entry);
  res.json({ ok: true });
});

app.get("/api/flagged-questions", (req, res) => {
  res.json({ questions: flaggedQuestions });
});

app.patch("/api/flagged-questions/:id/answer", (req, res) => {
  const id = Number(req.params.id);
  const { answer } = req.body;
  if (!answer?.trim()) return res.status(400).json({ error: "Answer required." });
  const q = flaggedQuestions.find(q => q.id === id);
  if (!q) return res.status(404).json({ error: "Question not found." });
  q.answer = answer.trim();
  q.answeredAt = new Date().toISOString();
  res.json({ ok: true });
});

app.get("/api/my-questions/:studentId", (req, res) => {
  const questions = flaggedQuestions.filter(q => q.studentId === req.params.studentId);
  res.json({ questions });
});

app.delete("/api/flagged-questions/:id", (req, res) => {
  const id = Number(req.params.id);
  flaggedQuestions = flaggedQuestions.filter(q => q.id !== id);
  res.json({ ok: true });
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅ Backend running at http://localhost:${PORT}`);
  console.log(`   POST /api/upload  — upload course file`);
  console.log(`   POST /api/ask     — ask a question`);
  console.log(`   GET  /api/health  — check status\n`);
});