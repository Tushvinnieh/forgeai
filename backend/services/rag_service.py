import logging
from typing import Any

import chromadb
from groq import Groq
from sentence_transformers import SentenceTransformer

from config import config

logger = logging.getLogger(__name__)


class RAGService:
    """Manages embedding, vector storage, and LLM interactions."""

    def __init__(self):
        self._embedding_model: SentenceTransformer | None = None
        self._chroma_client: chromadb.ClientAPI | None = None
        self._collection: chromadb.Collection | None = None
        self._groq_client: Groq | None = None

    @property
    def embedding_model(self) -> SentenceTransformer:
        if self._embedding_model is None:
            logger.info("Loading embedding model: %s", config.EMBEDDING_MODEL)
            self._embedding_model = SentenceTransformer(config.EMBEDDING_MODEL)
            logger.info("Embedding model loaded.")
        return self._embedding_model

    @property
    def chroma_client(self) -> chromadb.ClientAPI:
        if self._chroma_client is None:
            logger.info("Initializing ChromaDB at: %s", config.CHROMA_PATH)
            self._chroma_client = chromadb.PersistentClient(path=config.CHROMA_PATH)
        return self._chroma_client

    @property
    def collection(self) -> chromadb.Collection:
        if self._collection is None:
            self._collection = self.chroma_client.get_or_create_collection(
                name=config.CHROMA_COLLECTION
            )
            logger.info("ChromaDB collection ready: %s", config.CHROMA_COLLECTION)
        return self._collection

    @property
    def groq_client(self) -> Groq:
        if self._groq_client is None:
            logger.info("Initializing Groq client (model: %s)", config.GROQ_MODEL)
            self._groq_client = Groq(api_key=config.GROQ_API_KEY)
            logger.info("Groq client ready.")
        return self._groq_client

    def chunk_text(self, text: str) -> list[str]:
        """Split text into overlapping chunks."""
        chunks = []
        step = config.CHUNK_SIZE - config.CHUNK_OVERLAP
        for i in range(0, len(text), step):
            chunks.append(text[i : i + config.CHUNK_SIZE])
        return chunks

    def embed_and_store(
        self,
        chunks: list[str],
        filename: str,
    ) -> int:
        """Embed chunks and store in ChromaDB. Returns number of chunks stored."""
        if not chunks:
            return 0

        embeddings = self.embedding_model.encode(chunks).tolist()
        ids = [f"{filename}_{i}" for i in range(len(chunks))]
        metadatas = [{"source": filename} for _ in chunks]

        self.collection.add(
            documents=chunks,
            embeddings=embeddings,
            ids=ids,
            metadatas=metadatas,
        )

        logger.info("Stored %d chunks for %s", len(chunks), filename)
        return len(chunks)

    def retrieve(self, query: str, n_results: int | None = None, source_filter: str | None = None) -> dict[str, Any]:
        """Retrieve relevant chunks for a query, optionally filtered by source document."""
        n = n_results or config.MAX_CONTEXT_RESULTS
        query_embedding = self.embedding_model.encode([query]).tolist()[0]

        kwargs: dict[str, Any] = {
            "query_embeddings": [query_embedding],
            "n_results": n,
        }

        if source_filter:
            kwargs["where"] = {"source": source_filter}

        return self.collection.query(**kwargs)

    def generate_response(self, query: str, context: str) -> str:
        """Generate a response using the configured LLM provider."""
        system_prompt = config.SYSTEM_PROMPT

        if config.LLM_PROVIDER == "groq":
            return self._generate_groq(query, context, system_prompt)
        else:
            return self._generate_gemini(query, context, system_prompt)

    def _generate_groq(self, query: str, context: str, system_prompt: str) -> str:
        """Generate a response using Groq (Llama / Mixtral)."""
        if not config.GROQ_API_KEY:
            raise ValueError(
                "GROQ_API_KEY is not set. "
                "Get a free key from https://console.groq.com/keys "
                "and add it to backend/.env"
            )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"Context:\n{context}\n\nQuestion: {query}"},
        ]
        logger.info("Calling Groq model=%s", config.GROQ_MODEL)

        try:
            response = self.groq_client.chat.completions.create(
                model=config.GROQ_MODEL,
                messages=messages,
                temperature=0.3,
                max_tokens=2048,
            )
        except Exception as e:
            logger.error("Groq API error: %s", e)
            raise

        text = response.choices[0].message.content
        if not text:
            raise ValueError("Groq returned an empty response")

        return text

    def _generate_gemini(self, query: str, context: str, system_prompt: str) -> str:
        """Generate a response using Google Gemini (legacy)."""
        from google import genai

        if not config.GEMINI_API_KEY:
            raise ValueError(
                "GEMINI_API_KEY is not set. "
                "Get a free key from https://aistudio.google.com/apikey "
                "and add it to backend/.env"
            )

        client = genai.Client(api_key=config.GEMINI_API_KEY)
        prompt = f"{system_prompt}\n\nContext:\n{context}\n\nQuestion: {query}"
        logger.info("Calling Gemini model=%s", config.GEMINI_MODEL)

        try:
            response = client.models.generate_content(
                model=config.GEMINI_MODEL,
                contents=prompt,
            )
        except Exception as e:
            logger.error("Gemini API error: %s", e)
            raise

        if not response.text:
            raise ValueError("Gemini returned an empty response")

        return response.text

    def list_documents(self) -> list[dict[str, Any]]:
        """List all unique documents in the collection."""
        all_data = self.collection.get(include=["metadatas", "documents"])
        seen = {}
        for doc_id, metadata, doc in zip(
            all_data["ids"], all_data["metadatas"], all_data["documents"]
        ):
            source = metadata.get("source", "unknown")
            if source not in seen:
                seen[source] = {
                    "source": source,
                    "chunk_count": 0,
                    "total_chars": 0,
                }
            seen[source]["chunk_count"] += 1
            seen[source]["total_chars"] += len(doc)

        return list(seen.values())

    def delete_document(self, filename: str) -> int:
        """Delete all chunks for a given filename. Returns count deleted."""
        all_data = self.collection.get(include=["metadatas"])
        ids_to_delete = [
            doc_id
            for doc_id, metadata in zip(all_data["ids"], all_data["metadatas"])
            if metadata.get("source") == filename
        ]

        if ids_to_delete:
            self.collection.delete(ids=ids_to_delete)
            logger.info("Deleted %d chunks for %s", len(ids_to_delete), filename)

        return len(ids_to_delete)

    def clear_all(self) -> None:
        """Delete all data from the collection."""
        self.chroma_client.delete_collection(config.CHROMA_COLLECTION)
        self._collection = None
        self._chroma_client = None
        logger.info("Collection cleared: %s", config.CHROMA_COLLECTION)

    def health(self) -> dict[str, Any]:
        """Return health status of all components."""
        status = {
            "embedding_model": "ok",
            "chromadb": "ok",
            "gemini": "unknown",
        }

        # Check ChromaDB
        try:
            self.collection.count()
        except Exception as e:
            status["chromadb"] = f"error: {e}"

        # Check LLM provider
        if config.LLM_PROVIDER == "groq":
            if config.GROQ_API_KEY:
                status["gemini"] = f"ok (using Groq: {config.GROQ_MODEL})"
            else:
                status["gemini"] = "error: GROQ_API_KEY not set"
        else:
            if config.GEMINI_API_KEY:
                status["gemini"] = f"ok (using Gemini: {config.GEMINI_MODEL})"
            else:
                status["gemini"] = "error: GEMINI_API_KEY not set"

        return status


# Singleton instance
rag_service = RAGService()
