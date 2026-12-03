import io
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_case_graph_and_json_roundtrip():
    case = client.post("/api/cases", json={"name": "Round trip"}).json()
    a = client.post(f"/api/cases/{case['id']}/entities", json={"type": "domain", "value": "EXAMPLE.com."}).json()
    duplicate = client.post(f"/api/cases/{case['id']}/entities", json={"type": "domain", "value": "example.com"}).json()
    b = client.post(f"/api/cases/{case['id']}/entities", json={"type": "organization", "value": "Example Org"}).json()
    assert a["id"] == duplicate["id"]
    client.post(f"/api/cases/{case['id']}/relationships", json={"source_id": b["id"], "target_id": a["id"], "type": "owns", "source": "test"})
    exported = client.get(f"/api/cases/{case['id']}/export/json")
    imported = client.post("/api/import/json", files={"file": ("case.json", exported.content, "application/json")}).json()
    restored = client.get(f"/api/cases/{imported['id']}").json()
    assert len(restored["entities"]) == 2
    assert len(restored["relationships"]) == 1
    assert len(restored["evidence"]) == 1


def test_csv_validation_and_shortest_path():
    case = client.post("/api/cases", json={"name": "CSV"}).json()
    result = client.post(f"/api/cases/{case['id']}/import/csv", files={"file": ("items.csv", b"type,value\ndomain,example.net\n,missing\n", "text/csv")}).json()
    assert result == {"imported": 1, "errors": [{"row": 3, "message": "type and value are required"}]}
