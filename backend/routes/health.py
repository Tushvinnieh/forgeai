import logging

from flask import Blueprint, jsonify

from services import rag_service

logger = logging.getLogger(__name__)

health_bp = Blueprint("health", __name__)


@health_bp.route("/api/health", methods=["GET"])
def health_check():
    """Health check with component status."""
    component_status = rag_service.health()
    return jsonify(
        {
            "status": "ok",
            "message": "ForgeAI RAG Backend v0.3",
            "version": "0.3.0",
            "components": component_status,
        }
    )
