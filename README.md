# ⚖️ LexBot — React + FastAPI + RAG

A full-stack law awareness chatbot with:
- **React + Vite** frontend (ChatGPT-style dark UI)
- **FastAPI** backend with streaming SSE
- **FAISS** vector store for RAG
- **Gemma3:4b + nomic-embed-text** via Ollama

---

## 📁 Project Structure

```
lexbot/
├── backend/
│   ├── main.py          ← FastAPI server
│   ├── rag_engine.py    ← RAG pipeline
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   ├── components/
    │   │   ├── Sidebar.jsx / .module.css
    │   │   ├── ChatMessage.jsx / .module.css
    │   │   ├── ChatInput.jsx / .module.css
    │   │   └── Welcome.jsx / .module.css
    │   ├── hooks/
    │   │   └── useStatus.js
    │   └── api/
    │       └── client.js
    ├── index.html
    ├── vite.config.js
    └── package.json
```

---

## ⚡ Quick Start

### 1. Start Ollama
```bash
ollama serve
ollama pull gemma3:4b
ollama pull nomic-embed-text
```

### 2. Start Backend
```bash
cd backend
pip install -r requirements.txt
python main.py
# → running on http://localhost:8000
```

### 3. Start Frontend
```bash
cd frontend
npm install
npm run dev
# → open http://localhost:5173
```

---

## 🔌 API Endpoints

| Method | URL | Description |
|---|---|---|
| GET | /api/status | Ollama + RAG status |
| POST | /api/upload | Upload PDF/TXT/DOCX files |
| POST | /api/scrape | Scrape legal URLs |
| POST | /api/chat | Streaming SSE chat |
| DELETE | /api/reset | Reset FAISS index |

---

## 🌐 Recommended Legal Sources

```
https://indiankanoon.org/doc/1569253/
https://legislative.gov.in/sites/default/files/A1860-45.pdf
https://legislative.gov.in/sites/default/files/A2005-22.pdf
```