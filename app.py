import os
import logging
from typing import List, Dict, Any, Optional
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Import our custom services
from agent_service import AgentService
from gcp_service import GCPService

# Configure logger
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("app")

app = FastAPI(
    title="GCP Schema Architect",
    description="Skill-driven data architect using Google ADK to generate schemas, provision resources, and synthesize data.",
    version="1.0.0"
)

# Enable CORS for local development comfort
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Pydantic Models for API Requests/Responses ---

class ModelQuery(BaseModel):
    project_id: str
    region: str

class ChatMessage(BaseModel):
    role: str # "user" or "model"
    content: str

class SchemaGenerateRequest(BaseModel):
    project_id: str
    region: str
    model_name: str
    business_context: str
    database_preference: str # "structured", "unstructured", "both"
    chat_history: List[ChatMessage] = []
    dry_run: bool = False

class ProvisionRequest(BaseModel):
    project_id: str
    region: str
    schema_json: Dict[str, Any]
    dry_run: bool = False

class SyntheticDataRequest(BaseModel):
    project_id: str
    region: str
    model_name: str
    schema_json: Dict[str, Any]
    row_count: int = Field(default=10, ge=1, le=1000)
    doc_count: int = Field(default=5, ge=1, le=100)
    dry_run: bool = False

class SkillUpdate(BaseModel):
    content: str

class ResourceListRequest(BaseModel):
    project_id: str
    dry_run: bool = False

class ResourceDeleteRequest(BaseModel):
    project_id: str
    tables: List[str] = []
    files: List[str] = []
    dry_run: bool = False

class ResourceReadRequest(BaseModel):
    project_id: str
    resource_type: str # "table" or "file"
    resource_name: str
    limit: int = 50
    dry_run: bool = False

# --- API Endpoints ---

@app.post("/api/config/models")
def get_models(query: ModelQuery):
    """
    Returns available Vertex AI Models for project & region.
    """
    try:
        models = AgentService.get_available_models(query.project_id, query.region)
        return {"models": models}
    except Exception as e:
        logger.error(f"Error fetching models: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/schema/generate")
def generate_schema(req: SchemaGenerateRequest):
    """
    Invokes SchemaArchitectAgent via ADK to construct or update the schema.
    """
    try:
        history = [msg.dict() for msg in req.chat_history]
        result = AgentService.generate_schema(
            project_id=req.project_id,
            region=req.region,
            model_name=req.model_name,
            business_context=req.business_context,
            database_preference=req.database_preference,
            chat_history=history,
            dry_run=req.dry_run
        )
        return result
    except Exception as e:
        logger.error(f"Error generating schema: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/setup/provision")
def provision_resources(req: ProvisionRequest):
    """
    Creates requested BigQuery datasets/tables and/or GCS buckets.
    """
    try:
        results = []
        db_type = req.schema_json.get("database_type", "both")

        # Create BigQuery Structured tables
        if db_type in ["structured", "both"]:
            bq_res = GCPService.create_bigquery_resources(
                project_id=req.project_id,
                region=req.region,
                schema_json=req.schema_json,
                dry_run=req.dry_run
            )
            results.extend(bq_res)

        # Create GCS Unstructured buckets & directories
        if db_type in ["unstructured", "both"]:
            gcs_res = GCPService.create_gcs_resources(
                project_id=req.project_id,
                region=req.region,
                schema_json=req.schema_json,
                dry_run=req.dry_run
            )
            results.extend(gcs_res)

        return {"provision_results": results}
    except Exception as e:
        logger.error(f"Error provisioning resources: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/data/generate")
def generate_synthetic_data(req: SyntheticDataRequest):
    """
    Generates realistic, schema-aligned synthetic data and uploads/inserts it.
    """
    try:
        db_type = req.schema_json.get("database_type", "both")
        
        # 1. Synthesize values using Agent
        synthetic_data = AgentService.generate_synthetic_data(
            project_id=req.project_id,
            region=req.region,
            model_name=req.model_name,
            schema_json=req.schema_json,
            row_count=req.row_count,
            doc_count=req.doc_count,
            dry_run=req.dry_run
        )

        results = []

        # 2. Upload structured rows to BigQuery
        if db_type in ["structured", "both"] and "synthetic_data" in synthetic_data:
            bq_uploads = GCPService.upload_synthetic_data_to_bigquery(
                project_id=req.project_id,
                schema_json=req.schema_json,
                synthetic_data=synthetic_data["synthetic_data"],
                dry_run=req.dry_run
            )
            results.extend(bq_uploads)

        # 3. Upload unstructured files to GCS
        if db_type in ["unstructured", "both"] and "synthetic_files" in synthetic_data:
            buckets = req.schema_json.get("buckets", [])
            bucket_name = buckets[0].get("bucket_name") if buckets else f"{req.project_id}-lake"
            
            gcs_uploads = GCPService.upload_synthetic_files_to_gcs(
                project_id=req.project_id,
                bucket_name=bucket_name,
                synthetic_files=synthetic_data["synthetic_files"],
                dry_run=req.dry_run
            )
            results.extend(gcs_uploads)

        return {
            "uploaded_data": synthetic_data,
            "upload_results": results
        }
    except Exception as e:
        logger.error(f"Error generating synthetic data: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/skills")
def get_skills():
    """
    Lists metadata and current content of all local agent skills.
    """
    skills_info = []
    skills = ["bigquery_schema", "gcs_structure", "synthetic_data"]
    for sid in skills:
        content = AgentService.load_skill_content(sid)
        name = sid.replace("_", " ").title()
        skills_info.append({
            "id": sid,
            "name": name,
            "content": content
        })
    return {"skills": skills_info}

@app.post("/api/skills/{skill_id}")
def update_skill(skill_id: str, payload: SkillUpdate):
    """
    Updates SKILL.md for a given skill.
    """
    skills = ["bigquery_schema", "gcs_structure", "synthetic_data"]
    if skill_id not in skills:
        raise HTTPException(status_code=400, detail="Invalid skill ID.")

    skill_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "skills", skill_id, "SKILL.md")
    try:
        # Ensure parent directories exist
        os.makedirs(os.path.dirname(skill_path), exist_ok=True)
        with open(skill_path, "w", encoding="utf-8") as f:
            f.write(payload.content)
        return {"status": "success", "message": f"Skill {skill_id} successfully saved."}
    except Exception as e:
        logger.error(f"Failed to update skill {skill_id}: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/data/explore")
def explore_resources(req: ResourceListRequest):
    """
    Lists deployed tables and files for cleanup/exploration.
    """
    try:
        results = GCPService.list_resources(req.project_id, dry_run=req.dry_run)
        return results
    except Exception as e:
        logger.error(f"Error exploring resources: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/data/cleanup")
def cleanup_resources(req: ResourceDeleteRequest):
    """
    Deletes specified tables and files.
    """
    try:
        results = GCPService.delete_resources(req.project_id, req.tables, req.files, dry_run=req.dry_run)
        return results
    except Exception as e:
        logger.error(f"Error cleaning up resources: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/data/read_bq")
def read_bq_table(req: ResourceReadRequest):
    """
    Reads rows from a BQ table.
    """
    try:
        results = GCPService.read_bq_table(req.project_id, req.resource_name, req.limit, dry_run=req.dry_run)
        return results
    except Exception as e:
        logger.error(f"Error reading BQ table: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/data/read_gcs")
def read_gcs_file(req: ResourceReadRequest):
    """
    Reads text content from a GCS file.
    """
    try:
        results = GCPService.read_gcs_file(req.project_id, req.resource_name, dry_run=req.dry_run)
        return results
    except Exception as e:
        logger.error(f"Error reading GCS file: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# --- Serve Static Assets ---

static_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
if not os.path.exists(static_dir):
    os.makedirs(static_dir, exist_ok=True)

app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    # Start the app
    logger.info("Starting uvicorn server on http://localhost:8080")
    uvicorn.run("app:app", host="0.0.0.0", port=8080, reload=True)
