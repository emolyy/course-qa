# Course Q&A

An AI-powered Q&A tool for courses. Teachers upload a syllabus or course logistics file; students ask questions and get answers drawn strictly from that document. If the AI can't answer, students can flag the question for the instructor — and once the instructor answers, that response is fed back into the AI so future similar questions are answered automatically.

---

## Features

### Student View
- Ask questions about the course in a chat interface
- Answers are grounded strictly in the uploaded course document
- When a question can't be answered, students are prompted to notify the instructor with one click
- **My Questions tab** — students can track questions they've flagged and see instructor responses once posted

### Teacher View (password-protected)
- **Course Material tab** — upload a syllabus or logistics file (PDF, DOCX, TXT, MD)
- **Student Questions tab** — view all flagged student questions with timestamps
- Click **Answer** on any question to type a response directly in the UI
- Answered questions are automatically fed back into the AI — future similar questions get answered without manual effort
- Badge on the tab shows count of unanswered questions

### AI Behavior
- Powered by Claude (Anthropic) via the Messages API
- Uses prompt caching to reduce latency and API costs on repeated questions
- Answers only from course content — never guesses or uses outside knowledge
- Formats policy/grading answers as nested bullet points with bold headers
- Falls back gracefully with a helpful explanation when content is missing, rather than a bare refusal

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express |
| AI | Anthropic Claude (`claude-haiku-4-5`) via `@anthropic-ai/sdk` |
| File parsing | `pdf-parse`, `mammoth` (DOCX), native UTF-8 (TXT/MD) |
| Frontend | Vanilla HTML, CSS, JavaScript — no framework |
| Storage | In-memory (no database required) |

---

## Project Structure

```
course-qa/
├── backend/
│   ├── server.js          ← Express API: file parsing, Claude calls, Q&A store
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── index.html         ← App shell, student/teacher views
    ├── style.css          ← All styles
    └── app.js             ← All client-side logic
```

---

## Setup

### 1. Clone the repo

```bash
git clone <your-repo-url>
cd course-qa
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env
```

Open `.env` and add your Anthropic API key:

```
ANTHROPIC_API_KEY=sk-ant-your-key-here
PORT=3001
```

Get a key at [console.anthropic.com](https://console.anthropic.com).

Start the backend:

```bash
# Development (auto-restart on file change, Node 18+)
npm run dev

# Production
npm start
```

You should see:
```
✅ Backend running at http://localhost:3001
```

### 3. Frontend

Open a new terminal:

```bash
cd frontend
python3 -m http.server 5500
```

Then open **http://localhost:5500** in your browser.

> The frontend expects the backend at `http://localhost:3001`. If you change the backend port, update `API_BASE` at the top of `frontend/app.js`.

---

## How to Use

### As a Teacher

1. Click **Teacher Login** in the top-right corner
2. Enter the teacher password — default is **`teacher`** (change it in `frontend/app.js` line 2)
3. Go to the **Course Material** tab and upload your syllabus or logistics file
4. Switch to the **Student Questions** tab to see flagged questions from students
5. Click **Answer** on any question, type your response, and click **Send Answer**
6. Your answer is immediately available to the AI for future similar questions

### As a Student

1. Open the app — if a teacher has uploaded a file, the chat is ready
2. Type your question and press Enter or click the send button
3. If the AI can't answer, you'll see an explanation and a prompt: **"Would you like to let your instructor know?"**
4. Click **Yes** to flag it — the instructor will see it in their dashboard
5. Switch to **My Questions** tab to track your flagged questions and check for instructor responses

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Check if backend is running and context is loaded |
| `POST` | `/api/upload` | Upload a course file (`multipart/form-data`, field: `file`) |
| `POST` | `/api/ask` | Ask a question (`{ "question": "..." }`) |
| `DELETE` | `/api/context` | Clear the stored course context |
| `POST` | `/api/flag-question` | Flag a question for the instructor (`{ "question", "studentId" }`) |
| `GET` | `/api/flagged-questions` | Get all flagged questions (teacher view) |
| `PATCH` | `/api/flagged-questions/:id/answer` | Submit an instructor answer (`{ "answer": "..." }`) |
| `GET` | `/api/my-questions/:studentId` | Get flagged questions for a specific student |
| `DELETE` | `/api/flagged-questions/:id` | Dismiss a question |

---

## Supported File Types

| Type | Parser |
|---|---|
| PDF | `pdf-parse` — extracts all text layers |
| DOCX | `mammoth` — extracts raw text |
| TXT / MD | Read directly as UTF-8 |

---

## Configuration

| Setting | Location | Default |
|---|---|---|
| Teacher password | `frontend/app.js` line 2 | `teacher` |
| Claude model | `backend/server.js` | `claude-haiku-4-5-20251001` |
| Max file size | `backend/server.js` | 20 MB |
| Backend port | `.env` | `3001` |

---

## Notes

- **Context is stored in memory.** Restarting the server clears the uploaded document and all flagged questions. For production, replace with a database (e.g., PostgreSQL or Supabase).
- **Student identity** is tracked via a random ID stored in `localStorage`. Clearing browser storage resets the student's question history.
- **Prompt caching** is enabled — after the first question, the course document is cached by the API, keeping costs low and responses fast.
- **Teacher answers feed the AI** — once an instructor answers a flagged question, that Q&A pair is injected into the system prompt for all future requests.
