import logging
import os

from flask import Flask
from flask_cors import CORS

from config import config
from routes import health_bp, upload_bp, chat_bp, documents_bp
from services import rag_service

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def create_app() -> Flask:
    """Application factory."""
    app = Flask(__name__)

    # Allow CORS from frontend domain and localhost for development
    cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
    CORS(app, origins=cors_origins)

    # Config
    app.config["UPLOAD_FOLDER"] = config.UPLOAD_FOLDER
    app.config["MAX_CONTENT_LENGTH"] = config.MAX_CONTENT_LENGTH
    os.makedirs(config.UPLOAD_FOLDER, exist_ok=True)

    # Register blueprints
    app.register_blueprint(health_bp)
    app.register_blueprint(upload_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(documents_bp)

    # Eagerly initialize AI components
    logger.info("Forging AI components...")
    _ = rag_service.embedding_model
    _ = rag_service.collection
    if config.LLM_PROVIDER == "groq":
        _ = rag_service.groq_client
    logger.info("AI components ready!")

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(debug=config.DEBUG, host=config.HOST, port=config.PORT)