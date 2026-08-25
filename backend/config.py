import os
from dotenv import load_dotenv

load_dotenv()


class Config:
    """Application configuration loaded from environment variables."""

    # Flask
    DEBUG = os.getenv("FLASK_DEBUG", "true").lower() == "true"
    HOST = os.getenv("FLASK_HOST", "0.0.0.0")
    PORT = int(os.getenv("FLASK_PORT", "5000"))

    # Upload
    UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER", "uploads")
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", str(16 * 1024 * 1024)))  # 16MB
    ALLOWED_EXTENSIONS = {"pdf", "txt"}

    # Embedding
    EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")

    # ChromaDB
    CHROMA_PATH = os.getenv("CHROMA_PATH", "./chroma_db")
    CHROMA_COLLECTION = os.getenv("CHROMA_COLLECTION", "forgeai_docs")

    # LLM Provider: "groq" or "gemini"
    LLM_PROVIDER = os.getenv("LLM_PROVIDER", "groq")

    # Groq
    GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

    # Gemini (legacy)
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.6-flash")

    # Shared
    SYSTEM_PROMPT = os.getenv(
        "SYSTEM_PROMPT",
        "You are ForgeAI. Answer using ONLY the provided context. Cite sources.",
    )

    # RAG
    CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "500"))
    CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "50"))
    MAX_CONTEXT_RESULTS = int(os.getenv("MAX_CONTEXT_RESULTS", "3"))
    MAX_QUERY_LENGTH = int(os.getenv("MAX_QUERY_LENGTH", "2000"))


config = Config()
