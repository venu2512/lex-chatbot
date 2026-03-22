"""
LexBot FastAPI Backend
Handles RAG pipeline + Ollama chat, exposes REST API for React frontend.
"""

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
import requests
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from rag_engine import LawRAGEngine

app = FastAPI(title="LexBot API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Singleton RAG engine ──────────────────────────────────────────────────────
rag = LawRAGEngine()

OLLAMA_BASE  = "http://localhost:11434"
CHAT_MODEL   = "gemma3:4b"

LAW_SYSTEM_PROMPT = """You are LexBot, an expert Indian law awareness assistant.
Help citizens understand their legal rights and obligations in clear, simple language.
Always cite the relevant law, section, or article when applicable.
End every answer with: ⚠️ This is general legal information, not legal advice. Consult a qualified lawyer for your specific situation."""


# ── Models ────────────────────────────────────────────────────────────────────
class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    use_rag: bool = True

class ScrapeRequest(BaseModel):
    urls: list[str]

class StatusResponse(BaseModel):
    ollama_online: bool
    rag_ready: bool
    doc_count: int
    chunk_count: int
    indexed_files: list[str]


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/api/status", response_model=StatusResponse)
def get_status():
    try:
        r = requests.get(f"{OLLAMA_BASE}/api/tags", timeout=3)
        ollama_ok = r.status_code == 200
    except:
        ollama_ok = False

    return StatusResponse(
        ollama_online=ollama_ok,
        rag_ready=len(rag.chunks) > 0,
        doc_count=len(set(c["source"] for c in rag.chunks)) if rag.chunks else 0,
        chunk_count=len(rag.chunks),
        indexed_files=list(set(c["source"] for c in rag.chunks)) if rag.chunks else [],
    )


@app.post("/api/upload")
async def upload_files(files: list[UploadFile] = File(...)):
    """Index uploaded PDF/TXT/DOCX files into FAISS."""
    if not files:
        raise HTTPException(400, "No files provided")

    class FakeFile:
        def __init__(self, name, data, mime):
            self.name = name
            self._data = data
            self.type = mime
            self.size = len(data)
            self._pos = 0
        def read(self):
            return self._data
        def seek(self, pos):
            self._pos = pos

    fake_files = []
    for f in files:
        data = await f.read()
        mime = f.content_type or "application/octet-stream"
        fake_files.append(FakeFile(f.filename, data, mime))

    try:
        result = rag.index_files(fake_files)
        return {"success": True, "docs": result["docs"], "chunks": result["chunks"], "filenames": result["filenames"]}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/api/scrape")
def scrape_urls(req: ScrapeRequest):
    """Scrape and index legal URLs."""
    if not req.urls:
        raise HTTPException(400, "No URLs provided")
    try:
        result = rag.index_urls(req.urls)
        return {"success": True, "docs": result["docs"], "chunks": result["chunks"], "filenames": result["filenames"]}
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/api/chat")
def chat(req: ChatRequest):
    """
    Chat endpoint — streams response using SSE (Server-Sent Events).
    Uses RAG if documents are indexed, else direct Gemma3 chat.
    """
    question = req.messages[-1].content if req.messages else ""
    history  = [{"role": m.role, "content": m.content} for m in req.messages[:-1]]

    def stream_rag():
        # Retrieve context
        retrieved = rag._search(question, top_k=4) if (req.use_rag and rag.chunks) else []

        sources = []
        context_text = ""
        if retrieved:
            parts = []
            for i, c in enumerate(retrieved, 1):
                pg = f" (Page {c['page']})" if c.get("page") else ""
                parts.append(f"[{i}] Source: {c['source']}{pg}\n{c['text']}")
                sources.append({
                    "source": c["source"],
                    "page": c.get("page"),
                    "excerpt": c["text"][:200],
                })
            context_text = "\n\n---\n\n".join(parts)

        # Build system prompt
        if context_text:
            system = f"""You are LexBot, an expert Indian law awareness assistant.
Answer ONLY based on the provided legal excerpts below.
If the answer is not in the excerpts say you couldn't find it.
Always cite which law/section you are referring to.
End every answer with: ⚠️ This is general legal information, not legal advice. Consult a qualified lawyer.

LEGAL EXCERPTS:
{context_text}"""
        else:
            system = LAW_SYSTEM_PROMPT

        # Build messages
        messages = [{"role": "system", "content": system}]
        messages.extend(history)
        messages.append({"role": "user", "content": question})

        # Send sources first as a special SSE event
        yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"

        # Stream from Ollama
        payload = {
            "model": CHAT_MODEL,
            "messages": messages,
            "stream": True,
            "options": {"temperature": 0.3, "num_predict": 1024},
        }
        with requests.post(f"{OLLAMA_BASE}/api/chat", json=payload, stream=True, timeout=120) as resp:
            resp.raise_for_status()
            for line in resp.iter_lines():
                if line:
                    chunk = json.loads(line)
                    token = chunk.get("message", {}).get("content", "")
                    if token:
                        yield f"data: {json.dumps({'type': 'token', 'token': token})}\n\n"
                    if chunk.get("done"):
                        yield f"data: {json.dumps({'type': 'done'})}\n\n"
                        break

    return StreamingResponse(stream_rag(), media_type="text/event-stream")


@app.delete("/api/reset")
def reset_index():
    rag.reset()
    return {"success": True}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)