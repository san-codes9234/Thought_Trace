"""Route-level tests for curated problem catalog endpoints."""
from fastapi.testclient import TestClient


def test_list_problems_public_and_complete(client: TestClient):
    """Verify GET /api/v1/problems is publicly accessible and returns 100 problems with pagination."""
    response = client.get("/api/v1/problems")
    assert response.status_code == 200
    data = response.json()

    assert data["total"] == 100
    assert len(data["items"]) == 20
    assert data["limit"] == 20
    assert data["offset"] == 0

    # Request with limit=50
    resp_all = client.get("/api/v1/problems?limit=50")
    assert resp_all.status_code == 200
    data_all = resp_all.json()
    assert data_all["total"] == 100
    assert len(data_all["items"]) == 50

    first = data["items"][0]
    assert first["id"] == "prob_two_sum"
    assert first["isUrlVerified"] is False
    assert first["isDevelopmentSeed"] is True
    assert "skillMappings" in first
    assert len(first["skillMappings"]) >= 1


def test_list_problems_filtering_by_difficulty(client: TestClient):
    """Verify filtering by difficulty level."""
    # Filter easy
    response_easy = client.get("/api/v1/problems?difficulty=easy")
    assert response_easy.status_code == 200
    data_easy = response_easy.json()
    assert data_easy["total"] == 32
    assert all(p["difficulty"] == "easy" for p in data_easy["items"])

    # Filter medium
    response_med = client.get("/api/v1/problems?difficulty=medium")
    assert response_med.status_code == 200
    data_med = response_med.json()
    assert data_med["total"] == 54
    assert all(p["difficulty"] == "medium" for p in data_med["items"])

    # Filter hard
    response_hard = client.get("/api/v1/problems?difficulty=hard")
    assert response_hard.status_code == 200
    data_hard = response_hard.json()
    assert data_hard["total"] == 14
    assert all(p["difficulty"] == "hard" for p in data_hard["items"])


def test_list_problems_filtering_by_skill_id(client: TestClient):
    """Verify filtering by mapped skillId."""
    response = client.get("/api/v1/problems?skillId=skill_two_pointers")
    assert response.status_code == 200
    data = response.json()
    assert data["total"] > 0

    for item in data["items"]:
        skill_ids = [m["skillId"] for m in item["skillMappings"]]
        assert "skill_two_pointers" in skill_ids


def test_list_problems_pagination(client: TestClient):
    """Verify limit and offset pagination parameters."""
    response_page1 = client.get("/api/v1/problems?limit=5&offset=0")
    assert response_page1.status_code == 200
    data1 = response_page1.json()
    assert len(data1["items"]) == 5
    assert data1["limit"] == 5
    assert data1["offset"] == 0

    response_page2 = client.get("/api/v1/problems?limit=5&offset=5")
    assert response_page2.status_code == 200
    data2 = response_page2.json()
    assert len(data2["items"]) == 5
    assert data2["limit"] == 5
    assert data2["offset"] == 5

    # Confirm page 1 and page 2 contain different problems
    assert data1["items"][0]["id"] != data2["items"][0]["id"]


def test_list_problems_invalid_parameters_return_422(client: TestClient):
    """Verify invalid query parameter returns 422 with RFC 7807 problem details."""
    # Invalid difficulty enum value
    response = client.get("/api/v1/problems?difficulty=invalid_difficulty")
    assert response.status_code == 422
    data = response.json()
    assert data["type"] == "https://thoughttrace.dev/errors/validation-error"

    # Limit exceeding 50 max
    response_limit = client.get("/api/v1/problems?limit=100")
    assert response_limit.status_code == 422

    # Negative offset
    response_offset = client.get("/api/v1/problems?offset=-1")
    assert response_offset.status_code == 422


def test_get_problem_by_id_success(client: TestClient):
    """Verify GET /api/v1/problems/{id} returns single problem metadata."""
    response = client.get("/api/v1/problems/prob_two_sum")
    assert response.status_code == 200
    data = response.json()

    assert data["id"] == "prob_two_sum"
    assert data["title"] == "Two Sum"
    assert data["platform"] == "leetcode"
    assert data["externalUrl"] == "https://leetcode.com/problems/two-sum/"
    assert data["normalizedDifficulty"] == 1.5
    assert data["isUrlVerified"] is False


def test_get_problem_by_id_not_found(client: TestClient):
    """Verify unknown problem ID returns 404 Not Found."""
    response = client.get("/api/v1/problems/prob_nonexistent_id")
    assert response.status_code == 404
    data = response.json()
    assert "not found" in data["detail"].lower()
