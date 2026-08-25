import logging
import os

import PyPDF2
from flask import Blueprint, current_app, jsonify, request

from config import config
from services import rag_service

logger = logging.getLogger(__name__)

upload_bp = Blueprint("upload", __name__)


@upload_bp.route("/api/upload", methods=["POST"])
def upload_and_process():
    """Upload a PDF or TXT file, chunk it, embed, and store in ChromaDB."""
    # Validate file presence
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400

    file = request.files["file"]

    # Validate filename
    if not file.filename or "." not in file.filename:
        return jsonify({"error": "Invalid filename"}), 400

    # Validate extension
    ext = file.filename.rsplit(".", 1)[1].lower()
    if ext not in config.ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(config.ALLOWED_EXTENSIONS))
        return jsonify({"error": f"Only {allowed} files allowed"}), 400

    # Save file
    filepath = os.path.join(current_app.config["UPLOAD_FOLDER"], file.filename)
    try:
        file.save(filepath)
    except Exception as e:
        logger.error("Failed to save file: %s", e)
        return jsonify({"error": "Failed to save file"}), 500

    # Extract text
    text_content = ""
    try:
        if ext == "pdf":
            reader = PyPDF2.PdfReader(filepath)
            text_content = "\n".join(
                [page.extract_text() or "" for page in reader.pages]
            )
        else:
            with open(filepath, "r", encoding="utf-8") as f:
                text_content = f.read()
    except Exception as e:
        logger.error("Failed to read file %s: %s", file.filename, e)
        return jsonify({"error": f"Failed to read file: {str(e)}"}), 500

    if not text_content.strip():
        return jsonify({"error": "File appears to be empty"}), 400

    # Chunk and store
    try:
        chunks = rag_service.chunk_text(text_content)
        chunk_count = rag_service.embed_and_store(chunks, file.filename)
    except Exception as e:
        logger.error("Failed to process file %s: %s", file.filename, e)
        return jsonify({"error": f"Failed to process file: {str(e)}"}), 500

    logger.info("Processed %s: %d chunks, %d bytes", file.filename, chunk_count, os.path.getsize(filepath))

    return jsonify(
        {
            "message": "Processed successfully",
            "filename": file.filename,
            "chunks": chunk_count,
            "size": os.path.getsize(filepath),
        }
    )
