import os
from pathlib import Path
from typing import List, Dict, Any, Optional
import chromadb
from chromadb.config import Settings
from app.config import STORAGE_DIR

CHROMA_PERSIST_DIR = STORAGE_DIR / "chroma_db"
CHROMA_PERSIST_DIR.mkdir(parents=True, exist_ok=True)
COLLECTION_NAME = "safevision_safety_docs"


class ChromaVectorStore:
    """
    Persistent ChromaDB vector database service for SafeVision AI workplace safety documentation.
    Maintains embeddings, document section metadata, and enables semantic vector search.
    """
    _client: Optional[chromadb.PersistentClient] = None
    _collection: Optional[Any] = None

    @classmethod
    def get_client(cls) -> chromadb.PersistentClient:
        if cls._client is None:
            cls._client = chromadb.PersistentClient(
                path=str(CHROMA_PERSIST_DIR),
                settings=Settings(anonymized_telemetry=False)
            )
        return cls._client

    @classmethod
    def get_collection(cls):
        if cls._collection is None:
            client = cls.get_client()
            cls._collection = client.get_or_create_collection(
                name=COLLECTION_NAME,
                metadata={"hnsw:space": "cosine", "description": "SafeVision AI Workplace Safety Policies & Regulations"}
            )
        return cls._collection

    @classmethod
    def add_document_chunks(
        cls,
        document_id: int,
        document_title: str,
        category: str,
        chunks: List[Dict[str, Any]]
    ) -> int:
        """
        Embeds and stores document chunks in persistent ChromaDB.
        """
        if not chunks:
            return 0

        col = cls.get_collection()

        # Delete any existing chunks for this document first to avoid duplication
        cls.delete_document_chunks(document_id)

        ids = []
        documents = []
        metadatas = []

        for idx, chunk in enumerate(chunks):
            chunk_id = f"doc_{document_id}_chunk_{chunk.get('chunk_index', idx)}"
            content = (chunk.get("content") or "").strip()
            if not content:
                continue

            ids.append(chunk_id)
            documents.append(content)
            metadatas.append({
                "document_id": int(document_id),
                "document_title": str(document_title),
                "category": str(category or "General Safety"),
                "page_number": int(chunk.get("page_number", 1)),
                "section_title": str(chunk.get("section_title") or f"Section {chunk.get('page_number', 1)}"),
                "chunk_index": int(chunk.get("chunk_index", idx)),
                "token_count": int(chunk.get("token_count", len(content.split())))
            })

        if ids:
            # Add in batches of 100 to ensure smooth vector generation
            batch_size = 100
            for i in range(0, len(ids), batch_size):
                col.add(
                    ids=ids[i:i+batch_size],
                    documents=documents[i:i+batch_size],
                    metadatas=metadatas[i:i+batch_size]
                )

        return len(ids)

    @classmethod
    def delete_document_chunks(cls, document_id: int) -> None:
        """
        Removes all vector embeddings and metadata for a specific document from ChromaDB.
        """
        try:
            col = cls.get_collection()
            col.delete(where={"document_id": int(document_id)})
        except Exception as e:
            print(f"[ChromaDB] Notice deleting document {document_id}: {e}")

    @classmethod
    def query_similar_chunks(
        cls,
        query: str,
        top_k: int = 5,
        document_id: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Performs semantic vector search in ChromaDB.
        Returns matched passages with similarity scores and page metadata.
        """
        if not query or not query.strip():
            return []

        col = cls.get_collection()
        where_filter = {"document_id": int(document_id)} if document_id else None

        try:
            total_items = col.count()
            if total_items == 0:
                return []

            k = min(top_k, total_items)
            results = col.query(
                query_texts=[query.strip()],
                n_results=k,
                where=where_filter
            )

            matched_chunks = []
            if results and results.get("documents") and results["documents"][0]:
                docs = results["documents"][0]
                metas = results["metadatas"][0] if results.get("metadatas") else [{}] * len(docs)
                distances = results["distances"][0] if results.get("distances") else [0.5] * len(docs)
                ids = results["ids"][0] if results.get("ids") else [""] * len(docs)

                for doc_text, meta, dist, cid in zip(docs, metas, distances, ids):
                    # In cosine distance: 0 is identical, 2 is opposite. Convert to 0-1 similarity score
                    similarity = max(0.0, min(1.0, 1.0 - (float(dist) / 2.0)))
                    matched_chunks.append({
                        "id": cid,
                        "document_id": meta.get("document_id"),
                        "document_title": meta.get("document_title", "Safety Document"),
                        "category": meta.get("category", "General Safety"),
                        "page_number": meta.get("page_number", 1),
                        "section_title": meta.get("section_title", "General"),
                        "chunk_index": meta.get("chunk_index", 0),
                        "content": doc_text,
                        "similarity_score": round(similarity, 4),
                        "distance": round(float(dist), 4),
                        "vector_matched": True
                    })

            return matched_chunks
        except Exception as e:
            print(f"[ChromaDB] Vector query notice: {e}")
            return []

    @classmethod
    def ensure_document_indexed(cls, doc, db) -> bool:
        """
        Checks whether vectors already exist in ChromaDB for a document;
        only indexes from SQLite chunks if missing, avoiding duplicate embedding generation.
        """
        try:
            col = cls.get_collection()
            existing = col.get(where={"document_id": int(doc.id)}, limit=1)
            if existing and existing.get("ids") and len(existing["ids"]) > 0:
                return True
            from app.models import DocumentChunk
            db_chunks = db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).order_by(DocumentChunk.chunk_index.asc()).all()
            if not db_chunks:
                return False
            chunk_dicts = [
                {
                    "chunk_index": c.chunk_index,
                    "page_number": c.page_number,
                    "section_title": c.section_title or f"Page {c.page_number}",
                    "content": c.content,
                    "token_count": c.token_count,
                }
                for c in db_chunks
            ]
            cls.add_document_chunks(
                document_id=doc.id,
                document_title=doc.title,
                category=doc.document_type or "General Safety",
                chunks=chunk_dicts
            )
            return True
        except Exception as e:
            print(f"[ChromaDB] ensure_document_indexed notice: {e}")
            return False

    @classmethod
    def get_collection_stats(cls) -> Dict[str, Any]:
        """Returns statistics on the indexed ChromaDB collection."""
        try:
            col = cls.get_collection()
            count = col.count()
            return {
                "collection_name": COLLECTION_NAME,
                "total_embedded_chunks": count,
                "persist_directory": str(CHROMA_PERSIST_DIR),
                "is_active": True
            }
        except Exception as e:
            return {
                "collection_name": COLLECTION_NAME,
                "total_embedded_chunks": 0,
                "error": str(e),
                "is_active": False
            }

