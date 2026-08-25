import logging
import os

from flask import Blueprint, jsonify, request

from services import rag_service

logger = logging.getLogger(__name__)

documents_bp = Blueprint("documents", __name__)


@documents_bp.route("/api/documents", methods=["GET"])
def list_documents():
    """List all documents in the knowledge base."""
    try:
        docs = rag_service.list_documents()
    except Exception as e:
        logger.error("Failed to list documents: %s", e)
        return jsonify({"error": "Failed to list documents"}), 500

    return jsonify({"documents": docs, "count": len(docs)})


@documents_bp.route("/api/documents/<filename>", methods=["DELETE"])
def delete_document(filename: str):
    """Delete a document and all its chunks from the knowledge base."""
    try:
        deleted = rag_service.delete_document(filename)
    except Exception as e:
        logger.error("Failed to delete document %s: %s", filename, e)
        return jsonify({"error": "Failed to delete document"}), 500

    if deleted == 0:
        return jsonify({"error": "Document not found"}), 404

    # Also remove the physical file if it exists
    upload_folder = os.getenv("UPLOAD_FOLDER", "uploads")
    filepath = os.path.join(upload_folder, filename)
    if os.path.exists(filepath):
        os.remove(filepath)

    return jsonify({"message": f"Deleted {deleted} chunks for {filename}"})


@documents_bp.route("/api/documents", methods=["DELETE"])
def clear_all_documents():
    """Clear all documents from the knowledge base."""
    try:
        rag_service.clear_all()
    except Exception as e:
        logger.error("Failed to clear documents: %s", e)
        return jsonify({"error": "Failed to clear documents"}), 500

    return jsonify({"message": "All documents cleared"})
