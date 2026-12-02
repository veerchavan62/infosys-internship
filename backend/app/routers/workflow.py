from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.security import get_current_user
from app.langgraph_workflow import run_visiondesk_workflow, visiondesk_workflow_app

router = APIRouter(prefix="/api/workflow", tags=["LangGraph Agentic Workflow"])


class WorkflowChatMessage(BaseModel):
    role: str
    content: str


class WorkflowAskRequest(BaseModel):
    question: str
    conversation_history: Optional[List[WorkflowChatMessage]] = Field(default_factory=list)
    document_id: Optional[int] = None
    site_id: Optional[int] = None
    top_k: int = Field(default=5, ge=1, le=12)


@router.get("/graph")
def get_workflow_architecture(current_user: User = Depends(get_current_user)):
    """Returns metadata about the compiled VisionDesk AI LangGraph agentic workflow."""
    graph_repr = visiondesk_workflow_app.get_graph()
    nodes = [n for n in graph_repr.nodes.keys()]
    edges = [{"source": e.source, "target": e.target, "conditional": e.conditional} for e in graph_repr.edges]
    return {
        "name": "VisionDesk AI Safety & Compliance LangGraph Workflow",
        "nodes": nodes,
        "edges": edges,
        "routing_modes": ["general", "visual", "document", "both"]
    }


@router.post("/ask")
def ask_langgraph_workflow(
    req: WorkflowAskRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Executes the 5-node LangGraph workflow:
    Query Analysis -> Conditional Routing -> Visual Detection / Document Retrieval -> AI Answer Generation -> Answer Validation
    """
    question = (req.question or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    history = [{"role": m.role, "content": m.content} for m in (req.conversation_history or [])]

    try:
        result = run_visiondesk_workflow(
            question=question,
            db=db,
            conversation_history=history,
            document_id=req.document_id,
            site_id=req.site_id,
            user_role=current_user.role,
            assigned_site_id=current_user.assigned_site_id,
            top_k=req.top_k,
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"LangGraph workflow execution failed: {str(e)}"
        )
