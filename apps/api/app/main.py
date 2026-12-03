from __future__ import annotations

import csv
import hashlib
import io
import json
import socket
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "data"
DATA.mkdir(exist_ok=True)
engine = create_engine(f"sqlite:///{DATA / 'iklwa-link.db'}", connect_args={"check_same_thread": False})


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Case(Base):
    __tablename__ = "cases"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    description: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    layout: Mapped[dict] = mapped_column(JSON, default=dict)


class Entity(Base):
    __tablename__ = "entities"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    type: Mapped[str] = mapped_column(String)
    value: Mapped[str] = mapped_column(String)
    normalized: Mapped[str] = mapped_column(String, index=True)
    properties: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Relationship(Base):
    __tablename__ = "relationships"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    source_id: Mapped[str] = mapped_column(ForeignKey("entities.id"))
    target_id: Mapped[str] = mapped_column(ForeignKey("entities.id"))
    type: Mapped[str] = mapped_column(String)
    origin: Mapped[str] = mapped_column(String, default="analyst")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Evidence(Base):
    __tablename__ = "evidence"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    relationship_id: Mapped[str] = mapped_column(ForeignKey("relationships.id"))
    source: Mapped[str] = mapped_column(String)
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    transform: Mapped[str] = mapped_column(String, default="manual")
    version: Mapped[str] = mapped_column(String, default="1.0")
    record: Mapped[dict] = mapped_column(JSON, default=dict)


class Job(Base):
    __tablename__ = "jobs"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    case_id: Mapped[str] = mapped_column(ForeignKey("cases.id"), index=True)
    transform: Mapped[str] = mapped_column(String)
    input_ids: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String, default="queued")
    progress: Mapped[int] = mapped_column(default=0)
    result: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancel_requested: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


Base.metadata.create_all(engine)

app = FastAPI(title="IklwaLabs Link API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])


class CaseIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""


class EntityIn(BaseModel):
    type: str
    value: str
    properties: dict[str, Any] = {}


class RelationshipIn(BaseModel):
    source_id: str
    target_id: str
    type: str = "related_to"
    source: str = "Analyst observation"
    record: dict[str, Any] = {}


class LayoutIn(BaseModel):
    positions: dict[str, dict[str, float]]


class JobIn(BaseModel):
    transform: str
    entity_ids: list[str]
    limit: int = Field(default=50, ge=1, le=500)


def uid() -> str:
    return str(uuid.uuid4())


def norm(kind: str, value: str) -> str:
    value = value.strip()
    if kind in {"domain", "hostname", "url", "hash"}:
        return value.lower().rstrip(".")
    return " ".join(value.split()).lower()


def case_bundle(db: Session, case_id: str) -> dict:
    case = db.get(Case, case_id)
    if not case:
        raise HTTPException(404, "Case not found")
    entities = db.scalars(select(Entity).where(Entity.case_id == case_id)).all()
    rels = db.scalars(select(Relationship).where(Relationship.case_id == case_id)).all()
    evidence = db.scalars(select(Evidence).where(Evidence.case_id == case_id)).all()
    return {
        "schema_version": "1.0",
        "case": {"id": case.id, "name": case.name, "description": case.description, "created_at": case.created_at.isoformat(), "layout": case.layout},
        "entities": [{"id": e.id, "type": e.type, "value": e.value, "normalized": e.normalized, "properties": e.properties} for e in entities],
        "relationships": [{"id": r.id, "source_id": r.source_id, "target_id": r.target_id, "type": r.type, "origin": r.origin} for r in rels],
        "evidence": [{"id": e.id, "relationship_id": e.relationship_id, "source": e.source, "collected_at": e.collected_at.isoformat(), "transform": e.transform, "version": e.version, "record": e.record} for e in evidence],
    }


def add_entity(db: Session, case_id: str, item: EntityIn, entity_id: str | None = None) -> Entity:
    normalized = norm(item.type, item.value)
    existing = db.scalar(select(Entity).where(Entity.case_id == case_id, Entity.type == item.type, Entity.normalized == normalized))
    if existing:
        return existing
    entity = Entity(id=entity_id or uid(), case_id=case_id, type=item.type, value=item.value.strip(), normalized=normalized, properties=item.properties)
    db.add(entity)
    db.flush()
    return entity


def add_relationship(db: Session, case_id: str, item: RelationshipIn, origin: str = "analyst", transform: str = "manual", version: str = "1.0") -> Relationship:
    existing = db.scalar(select(Relationship).where(Relationship.case_id == case_id, Relationship.source_id == item.source_id, Relationship.target_id == item.target_id, Relationship.type == item.type))
    rel = existing or Relationship(id=uid(), case_id=case_id, source_id=item.source_id, target_id=item.target_id, type=item.type, origin=origin)
    if not existing:
        db.add(rel)
        db.flush()
    fingerprint = hashlib.sha256(json.dumps(item.record, sort_keys=True).encode()).hexdigest()
    duplicate = db.scalar(select(Evidence).where(Evidence.relationship_id == rel.id, Evidence.source == item.source, Evidence.record["fingerprint"].as_string() == fingerprint))
    if not duplicate:
        record = dict(item.record)
        record["fingerprint"] = fingerprint
        db.add(Evidence(id=uid(), case_id=case_id, relationship_id=rel.id, source=item.source, transform=transform, version=version, record=record))
    return rel


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/cases")
def list_cases():
    with Session(engine) as db:
        return [{"id": c.id, "name": c.name, "description": c.description, "created_at": c.created_at} for c in db.scalars(select(Case).order_by(Case.created_at.desc())).all()]


@app.post("/api/cases", status_code=201)
def create_case(item: CaseIn):
    with Session(engine) as db:
        case = Case(id=uid(), name=item.name, description=item.description)
        db.add(case); db.commit()
        return {"id": case.id, "name": case.name, "description": case.description}


@app.get("/api/cases/{case_id}")
def get_case(case_id: str):
    with Session(engine) as db:
        return case_bundle(db, case_id)


@app.post("/api/cases/{case_id}/entities", status_code=201)
def create_entity(case_id: str, item: EntityIn):
    with Session(engine) as db:
        if not db.get(Case, case_id): raise HTTPException(404, "Case not found")
        entity = add_entity(db, case_id, item); db.commit()
        return {"id": entity.id, "type": entity.type, "value": entity.value, "properties": entity.properties}


@app.post("/api/cases/{case_id}/relationships", status_code=201)
def create_relationship(case_id: str, item: RelationshipIn):
    with Session(engine) as db:
        if not db.get(Entity, item.source_id) or not db.get(Entity, item.target_id): raise HTTPException(400, "Both entities must exist")
        rel = add_relationship(db, case_id, item); db.commit()
        return {"id": rel.id}


@app.put("/api/cases/{case_id}/layout")
def save_layout(case_id: str, item: LayoutIn):
    with Session(engine) as db:
        case = db.get(Case, case_id)
        if not case: raise HTTPException(404, "Case not found")
        case.layout = item.positions; db.commit()
        return {"saved": True}


@app.post("/api/cases/{case_id}/import/csv")
async def import_csv(case_id: str, file: UploadFile = File(...)):
    text = (await file.read()).decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text)))
    errors, imported = [], 0
    with Session(engine) as db:
        for number, row in enumerate(rows, 2):
            kind, value = (row.get("type") or "").strip(), (row.get("value") or "").strip()
            if not kind or not value:
                errors.append({"row": number, "message": "type and value are required"}); continue
            add_entity(db, case_id, EntityIn(type=kind, value=value, properties={"import_row": number})); imported += 1
        db.commit()
    return {"imported": imported, "errors": errors}


@app.get("/api/cases/{case_id}/export/json")
def export_json(case_id: str):
    with Session(engine) as db:
        payload = case_bundle(db, case_id)
    return Response(json.dumps(payload, indent=2), media_type="application/json", headers={"Content-Disposition": "attachment; filename=iklwa-case.json"})


@app.post("/api/import/json", status_code=201)
async def import_json(file: UploadFile = File(...)):
    payload = json.loads(await file.read())
    if payload.get("schema_version") != "1.0": raise HTTPException(400, "Unsupported bundle schema")
    old_case = payload["case"]; new_id = uid(); mapping: dict[str, str] = {}
    with Session(engine) as db:
        db.add(Case(id=new_id, name=f"{old_case['name']} (imported)", description=old_case.get("description", ""), layout=old_case.get("layout", {})))
        for entity in payload.get("entities", []):
            mapping[entity["id"]] = uid()
            add_entity(db, new_id, EntityIn(type=entity["type"], value=entity["value"], properties=entity.get("properties", {})), mapping[entity["id"]])
        rel_mapping = {}
        for rel in payload.get("relationships", []):
            rid = uid(); rel_mapping[rel["id"]] = rid
            db.add(Relationship(id=rid, case_id=new_id, source_id=mapping[rel["source_id"]], target_id=mapping[rel["target_id"]], type=rel["type"], origin=rel.get("origin", "analyst")))
        for ev in payload.get("evidence", []):
            db.add(Evidence(id=uid(), case_id=new_id, relationship_id=rel_mapping[ev["relationship_id"]], source=ev["source"], collected_at=datetime.fromisoformat(ev["collected_at"]), transform=ev["transform"], version=ev["version"], record=ev.get("record", {})))
        db.commit()
    return {"id": new_id}


def run_dns(job_id: str):
    with Session(engine) as db:
        job = db.get(Job, job_id); job.status = "running"; job.progress = 10; db.commit()
        proposals = []
        try:
            for index, entity_id in enumerate(job.input_ids):
                db.refresh(job)
                if job.cancel_requested:
                    job.status = "cancelled"; job.result = {"proposals": proposals}; db.commit(); return
                entity = db.get(Entity, entity_id)
                if not entity or entity.type not in {"domain", "hostname"}: continue
                for family, _, _, _, addr in socket.getaddrinfo(entity.value, None):
                    if family in {socket.AF_INET, socket.AF_INET6}:
                        proposals.append({"source_id": entity.id, "type": "resolves_to", "entity": {"type": "ip", "value": addr[0]}, "evidence": {"resolver": "system", "record_type": "A" if family == socket.AF_INET else "AAAA"}})
                job.progress = min(90, 10 + int((index + 1) / max(1, len(job.input_ids)) * 80)); db.commit()
            unique = {(p["source_id"], p["entity"]["value"]): p for p in proposals}
            job.result = {"proposals": list(unique.values())}; job.progress = 100; job.status = "preview"; db.commit()
        except Exception as exc:
            job.status = "failed"; job.error = f"DNS lookup failed: {exc}"; db.commit()


@app.post("/api/cases/{case_id}/jobs", status_code=202)
def create_job(case_id: str, item: JobIn):
    if item.transform != "dns": raise HTTPException(400, "Unknown transform")
    with Session(engine) as db:
        job = Job(id=uid(), case_id=case_id, transform=item.transform, input_ids=item.entity_ids[:item.limit])
        db.add(job); db.commit(); job_id = job.id
    threading.Thread(target=run_dns, args=(job_id,), daemon=True).start()
    return {"id": job_id, "status": "queued"}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    with Session(engine) as db:
        job = db.get(Job, job_id)
        if not job: raise HTTPException(404, "Job not found")
        return {"id": job.id, "status": job.status, "progress": job.progress, "result": job.result, "error": job.error}


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str):
    with Session(engine) as db:
        job = db.get(Job, job_id)
        if not job: raise HTTPException(404, "Job not found")
        job.cancel_requested = True; db.commit(); return {"cancel_requested": True}


@app.post("/api/jobs/{job_id}/apply")
def apply_job(job_id: str):
    with Session(engine) as db:
        job = db.get(Job, job_id)
        if not job or job.status not in {"preview", "applied"}: raise HTTPException(409, "Job has no applicable results")
        for proposal in job.result.get("proposals", []):
            target = add_entity(db, job.case_id, EntityIn(**proposal["entity"]))
            add_relationship(db, job.case_id, RelationshipIn(source_id=proposal["source_id"], target_id=target.id, type=proposal["type"], source="DNS system resolver", record=proposal["evidence"]), "inferred", "dns", "1.0")
        job.status = "applied"; db.commit(); return {"applied": len(job.result.get("proposals", []))}


@app.get("/api/cases/{case_id}/analysis")
def analysis(case_id: str, kind: str, source: str | None = None, target: str | None = None):
    with Session(engine) as db:
        rels = db.scalars(select(Relationship).where(Relationship.case_id == case_id)).all()
    adj: dict[str, set[str]] = {}
    for r in rels:
        adj.setdefault(r.source_id, set()).add(r.target_id); adj.setdefault(r.target_id, set()).add(r.source_id)
    if kind == "common_neighbors" and source and target:
        return {"entity_ids": sorted(adj.get(source, set()) & adj.get(target, set()))}
    if kind == "components":
        seen, components = set(), []
        for node in adj:
            if node in seen: continue
            stack, group = [node], []
            while stack:
                current = stack.pop()
                if current in seen: continue
                seen.add(current); group.append(current); stack.extend(adj.get(current, set()) - seen)
            components.append(group)
        return {"components": components}
    if kind == "shortest_path" and source and target:
        queue = [[source]]; seen = {source}
        while queue:
            path = queue.pop(0); node = path[-1]
            if node == target:
                supporting = [r.id for a, b in zip(path, path[1:]) for r in rels if {r.source_id, r.target_id} == {a, b}]
                return {"entity_ids": path, "relationship_ids": supporting}
            for nxt in adj.get(node, set()) - seen: seen.add(nxt); queue.append(path + [nxt])
        return {"entity_ids": [], "relationship_ids": []}
    raise HTTPException(400, "Unsupported analysis or missing parameters")


@app.get("/api/cases/{case_id}/export/pdf")
def export_pdf(case_id: str):
    with Session(engine) as db: bundle = case_bundle(db, case_id)
    stream = io.BytesIO(); pdf = canvas.Canvas(stream, pagesize=A4); y = 800
    pdf.setTitle(bundle["case"]["name"]); pdf.setFont("Helvetica-Bold", 18); pdf.drawString(50, y, "IklwaLabs Link Investigation Report"); y -= 32
    pdf.setFont("Helvetica", 11); pdf.drawString(50, y, bundle["case"]["name"]); y -= 28
    for entity in bundle["entities"]:
        pdf.drawString(60, y, f"{entity['type']}: {entity['value'][:80]}"); y -= 16
        if y < 60: pdf.showPage(); y = 800
    pdf.save()
    return Response(stream.getvalue(), media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=iklwa-report.pdf"})


def seed():
    with Session(engine) as db:
        if db.scalar(select(Case)): return
        case = Case(id="seed-investigation", name="Kijani Infrastructure", description="Offline seeded investigation")
        db.add(case); db.flush()
        domain = add_entity(db, case.id, EntityIn(type="domain", value="example.org"))
        org = add_entity(db, case.id, EntityIn(type="organization", value="Kijani Research Cooperative"))
        note = add_entity(db, case.id, EntityIn(type="note", value="Domain appeared in the imported indicator list"))
        add_relationship(db, case.id, RelationshipIn(source_id=org.id, target_id=domain.id, type="owns", source="Seed fixture", record={"fixture": "offline"}))
        add_relationship(db, case.id, RelationshipIn(source_id=note.id, target_id=domain.id, type="mentions", source="Seed fixture", record={"fixture": "offline"}))
        db.commit()


seed()
