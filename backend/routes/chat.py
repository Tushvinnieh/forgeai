import logging

from flask import Blueprint, jsonify, request

from config import config
from services import rag_service

logger = logging.getLogger(__name__)

chat_bp = Blueprint("chat", __name__)


@chat_bp.route("/api/chat", methods=["POST"])
def chat():
    """Chat with RAG context retrieval."""
    data = request.json
    if not data:
        return jsonify({"error": "Request body required"}), 400

    query = data.get("query", "").strip()

    if not query:
        return jsonify({"error": "Query is required"}), 400

    if len(query) > config.MAX_QUERY_LENGTH:
        return jsonify({"error": f"Query too long (max {config.MAX_QUERY_LENGTH} chars)"}), 400

    # Optional: filter by source document
    source = data.get("source", "").strip()

    # Retrieve relevant chunks
    try:
        results = rag_service.retrieve(query, source_filter=source if source else None)
        documents = results.get("documents", [[]])[0]
        metadatas = results.get("metadatas", [[]])[0]
    except Exception as e:
        logger.error("Retrieval failed: %s", e)
        return jsonify({"error": "Failed to retrieve context"}), 500

    if not documents:
        return jsonify(
            {
                "answer": "No relevant documents found. Please upload some documents first.",
                "sources": [],
            }
        )

    context = "\n\n".join(documents)

    # Generate response
    try:
        answer = rag_service.generate_response(query, context)
    except Exception as e:
        logger.error("Generation failed: %s", e)
        return jsonify({"error": f"Failed to generate response: {str(e)}"}), 500

    return jsonify({"answer": answer, "sources": metadatas})
