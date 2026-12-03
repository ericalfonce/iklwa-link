"""Minimal transform SDK example; returns proposals and never mutates a case."""
from typing import Any


def run(entity: dict[str, Any], context: dict[str, Any]) -> dict[str, Any]:
    value = entity["value"]
    return {
        "entities": [{"client_id": "note-1", "type": "note", "value": f"Reviewed: {value}"}],
        "relationships": [{"source_id": entity["id"], "target_client_id": "note-1", "type": "annotated_by"}],
        "evidence": [{"source": "example.reverse-label", "record": {"input": value}}],
    }
