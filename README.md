# PaperPilot — AI Question Paper Generator

**PaperPilot** is a full-stack web application built for Maharashtra State Board tutors (SSC Class 10 & HSC Class 12) to generate question papers, practice tests, detailed answer keys, and step-wise marking schemes.

## Features

- **Dashboard**: Total tests generated, saved papers, question bank count, answer keys ready, subject-wise test statistics chart, recently generated tests, and activity feed.
- **4-Step AI Question Paper Generator**:
  1. **Academic Details** — Board (extensible), Class (SSC/HSC + custom), Subject, Medium (English / Marathi / Hindi where supported).
  2. **Chapters** — Individual, multiple, or entire syllabus selection + inline PDF/TXT/MD study material upload.
  3. **Test Configuration** — Title, marks, duration, difficulty (Easy/Medium/Hard/Mixed with % split), quick presets (`20M`, `40M`, `80M`), and full customization across **all 11 question types** (MCQ, Fill in the blanks, True/False, Match the following, Very short, Short, Long, Numerical, Diagram-based, Application-based, Case-based).
  4. **Generation & Review** — Inline editing, single-question regeneration, tutor review flags, save to Question Bank, Markdown export, print/PDF view, and one-click Answer Key generation.
- **AI Answer Key Generator**: Correct answers, explanations, step-by-step numerical solutions, expected key points, suggested marking scheme with step-wise marks sum check, review flags, editing, and print/PDF view.
- **My Question Papers**: Search, filter, duplicate, delete, open editor, print, and generate linked answer keys.
- **Question Bank**: Curated reusable question repository with manual add/edit/delete and verification status.
- **Study Materials**: Upload chapter PDFs/TXT/MD or paste reference notes/official blueprints with automatic text extraction and preview.
- **Settings**: Tutor/institute print header, AI provider setup (**Google Gemini**, **OpenAI-compatible / Groq / OpenRouter / Ollama**, or **Local Bank Only**) with live connection test, light/dark/system theme, and extensible Boards/Classes/Subjects/Chapters manager.

## Accuracy & Transparency

- Maharashtra State Board chapter lists are seeded as **reference** data — always verify against the latest Balbharati textbook.
- PaperPilot does **not** invent official board exam blueprints or marking schemes. Upload verified reference material in **Study Materials** to ground papers strictly.
- Uncertain facts or offline draft placeholders are explicitly flagged **Needs Tutor Review**.

## Quick Start

```bash
cd paperpilot
npm install
npm run build
npm start
```

Then open **http://localhost:3001** in your browser.

For development with hot reload:

```bash
npm run dev
```

Frontend runs on **http://localhost:5173** and proxies `/api` to the Express + SQLite backend on **http://localhost:3001**.

## Data Storage

All data (papers, questions, answer keys, settings, question bank, study materials) is stored locally in `data/paperpilot.db` (SQLite via Node 24's built-in `node:sqlite`) and `data/uploads/`.
