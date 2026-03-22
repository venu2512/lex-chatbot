"""
rag_engine.py
─────────────
LawRAGEngine: handles document ingestion (PDF, TXT, DOCX, URLs),
chunking, FAISS vector indexing, and retrieval-augmented generation
via Ollama (Gemma3:4b).
"""

from __future__ import annotations

import io
import os
import re
import json
import time
import requests
from typing import Callable, Optional
from pathlib import Path

# ── Optional heavy imports (lazy) ─────────────────────────────────────────────
# All imported inside methods so missing packages give clear errors.


# ── Constants ─────────────────────────────────────────────────────────────────
OLLAMA_BASE  = "http://localhost:11434"
EMBED_MODEL  = "nomic-embed-text"          # ollama pull nomic-embed-text
CHAT_MODEL   = "gemma3:4b"
CHUNK_SIZE   = 800    # characters
CHUNK_OVERLAP = 150

LAW_SYSTEM_PROMPT = """You are LexBot, an expert legal awareness assistant for Indian law.
Your role is to help citizens understand their legal rights and obligations.

STRICT RULES:
1. Answer ONLY based on the provided legal document excerpts below.
2. If the answer is not in the excerpts, say: "I couldn't find specific information about this in the indexed documents. Please consult a lawyer."
3. Always cite which law/section you are referring to.
4. Use simple, clear language that non-lawyers can understand.
5. End every answer with: "⚠️ This is general legal information, not legal advice. Consult a qualified lawyer for your specific situation."

LEGAL DOCUMENT EXCERPTS:
{context}

Answer the following question based strictly on the above excerpts:"""


# ─────────────────────────────────────────────────────────────────────────────
class LawRAGEngine:
    """
    Manages the full RAG pipeline:
      - Document loading (PDF / TXT / DOCX / URL)
      - Text chunking
      - Embedding via Ollama nomic-embed-text
      - FAISS vector store
      - Retrieval + generation via Ollama Gemma3:4b
    """

    def __init__(self):
        self.chunks: list[dict] = []      # {"text": ..., "source": ..., "page": ...}
        self.embeddings: list   = []       # parallel list of embedding vectors
        self.index              = None     # faiss.IndexFlatIP
        self.dimension: int     = 0

    # ── Embedding ─────────────────────────────────────────────────────────────
    def _embed(self, texts: list[str]) -> list[list[float]]:
        """Call Ollama embedding endpoint for a list of texts."""
        vectors = []
        for text in texts:
            resp = requests.post(
                f"{OLLAMA_BASE}/api/embeddings",
                json={"model": EMBED_MODEL, "prompt": text},
                timeout=60,
            )
            resp.raise_for_status()
            vectors.append(resp.json()["embedding"])
        return vectors

    def _embed_one(self, text: str) -> list[float]:
        return self._embed([text])[0]

    # ── FAISS index ───────────────────────────────────────────────────────────
    def _build_index(self):
        import faiss
        import numpy as np
        if not self.embeddings:
            return
        matrix = np.array(self.embeddings, dtype="float32")
        # L2-normalise for cosine similarity via inner product
        faiss.normalize_L2(matrix)
        self.dimension = matrix.shape[1]
        self.index = faiss.IndexFlatIP(self.dimension)
        self.index.add(matrix)

    def _search(self, query: str, top_k: int) -> list[dict]:
        import faiss
        import numpy as np
        if self.index is None or self.index.ntotal == 0:
            return []
        qvec = np.array([self._embed_one(query)], dtype="float32")
        faiss.normalize_L2(qvec)
        scores, indices = self.index.search(qvec, min(top_k, self.index.ntotal))
        results = []
        for score, idx in zip(scores[0], indices[0]):
            if idx >= 0:
                chunk = self.chunks[idx].copy()
                chunk["score"] = float(score)
                results.append(chunk)
        return results

    # ── Text chunking ─────────────────────────────────────────────────────────
    @staticmethod
    def _chunk_text(text: str, source: str, page: Optional[int] = None) -> list[dict]:
        chunks = []
        text = re.sub(r"\s+", " ", text).strip()
        start = 0
        while start < len(text):
            end = start + CHUNK_SIZE
            chunk_text = text[start:end].strip()
            if len(chunk_text) > 50:   # skip tiny fragments
                chunks.append({"text": chunk_text, "source": source, "page": page})
            start += CHUNK_SIZE - CHUNK_OVERLAP
        return chunks

    # ── Loaders ───────────────────────────────────────────────────────────────
    def _load_pdf(self, file_bytes: bytes, filename: str) -> list[dict]:
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))
        except ImportError:
            import PyPDF2 as pypdf
            reader = pypdf.PdfReader(io.BytesIO(file_bytes))

        all_chunks = []
        for page_num, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            if text.strip():
                all_chunks.extend(self._chunk_text(text, filename, page=page_num))
        return all_chunks

    def _load_txt(self, file_bytes: bytes, filename: str) -> list[dict]:
        text = file_bytes.decode("utf-8", errors="ignore")
        return self._chunk_text(text, filename)

    def _load_docx(self, file_bytes: bytes, filename: str) -> list[dict]:
        from docx import Document
        doc = Document(io.BytesIO(file_bytes))
        text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        return self._chunk_text(text, filename)

    def _load_url(self, url: str) -> list[dict]:
        from bs4 import BeautifulSoup
        headers = {"User-Agent": "Mozilla/5.0 LexBot/1.0"}
        resp = requests.get(url, headers=headers, timeout=30)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        # Remove nav/footer/script noise
        for tag in soup(["script", "style", "nav", "footer", "header", "aside"]):
            tag.decompose()
        text = soup.get_text(separator="\n")
        text = re.sub(r"\n{3,}", "\n\n", text).strip()
        source_name = url.split("/")[2]  # domain as source label
        return self._chunk_text(text, source_name)

    # ── Public: index files ───────────────────────────────────────────────────
    def index_files(
        self,
        uploaded_files,
        progress_callback: Optional[Callable] = None,
    ) -> dict:
        new_chunks = []
        filenames  = []

        for i, f in enumerate(uploaded_files):
            if progress_callback:
                progress_callback(i / len(uploaded_files), f"Loading {f.name}…")
            file_bytes = f.read()
            ext = Path(f.name).suffix.lower()

            if ext == ".pdf":
                chunks = self._load_pdf(file_bytes, f.name)
            elif ext in (".txt", ".md"):
                chunks = self._load_txt(file_bytes, f.name)
            elif ext in (".docx", ".doc"):
                chunks = self._load_docx(file_bytes, f.name)
            else:
                chunks = self._load_txt(file_bytes, f.name)

            new_chunks.extend(chunks)
            filenames.append(f.name)

        return self._add_chunks(new_chunks, filenames, progress_callback)

    # ── Public: index URLs ────────────────────────────────────────────────────
    def index_urls(
        self,
        urls: list[str],
        progress_callback: Optional[Callable] = None,
    ) -> dict:
        new_chunks = []
        filenames  = []

        for i, url in enumerate(urls):
            if progress_callback:
                progress_callback(i / len(urls), f"Scraping {url[:50]}…")
            try:
                chunks = self._load_url(url)
                new_chunks.extend(chunks)
                filenames.append(url)
            except Exception as e:
                print(f"[WARN] Failed to scrape {url}: {e}")

        return self._add_chunks(new_chunks, filenames, progress_callback)

    # ── Internal: embed + add to FAISS ────────────────────────────────────────
    def _add_chunks(self, new_chunks, filenames, progress_callback):
        if not new_chunks:
            return {"docs": 0, "chunks": 0, "filenames": filenames}

        total = len(new_chunks)
        batch_size = 10
        new_embeddings = []

        for i in range(0, total, batch_size):
            batch = new_chunks[i : i + batch_size]
            if progress_callback:
                pct = 0.3 + 0.6 * (i / total)
                progress_callback(pct, f"Embedding chunk {i+1}/{total}…")
            vecs = self._embed([c["text"] for c in batch])
            new_embeddings.extend(vecs)

        self.chunks.extend(new_chunks)
        self.embeddings.extend(new_embeddings)

        if progress_callback:
            progress_callback(0.95, "Building FAISS index…")
        self._build_index()

        return {"docs": len(filenames), "chunks": len(new_chunks), "filenames": filenames}

    # ── Public: query ─────────────────────────────────────────────────────────
    def query(
        self,
        question: str,
        top_k: int = 4,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> tuple[str, list[dict]]:
        """Retrieve relevant chunks, then generate answer via Ollama."""
        retrieved = self._search(question, top_k)

        if not retrieved:
            return (
                "I couldn't find relevant information in the indexed documents. "
                "Please ensure legal documents have been indexed, or rephrase your question.\n\n"
                "⚠️ This is general legal information, not legal advice. Consult a qualified lawyer.",
                [],
            )

        # Build context string
        context_parts = []
        for i, chunk in enumerate(retrieved, start=1):
            page_info = f" (Page {chunk['page']})" if chunk.get("page") else ""
            context_parts.append(
                f"[{i}] Source: {chunk['source']}{page_info}\n{chunk['text']}"
            )
        context = "\n\n---\n\n".join(context_parts)

        # Call Ollama
        system = LAW_SYSTEM_PROMPT.format(context=context)
        payload = {
            "model": CHAT_MODEL,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user",   "content": question},
            ],
            "stream": False,
            "options": {"temperature": temperature, "num_predict": max_tokens},
        }
        resp = requests.post(f"{OLLAMA_BASE}/api/chat", json=payload, timeout=120)
        resp.raise_for_status()
        answer = resp.json()["message"]["content"]

        # Format source metadata for UI
        sources = [
            {
                "source":  c["source"],
                "page":    c.get("page"),
                "excerpt": c["text"][:250],
                "score":   round(c.get("score", 0), 3),
            }
            for c in retrieved
        ]

        return answer, sources

    # ── Public: reset ─────────────────────────────────────────────────────────
    def reset(self):
        self.chunks     = []
        self.embeddings = []
        self.index      = None
        self.dimension  = 0