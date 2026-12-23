from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import SessionLocal
from app.models.project import Proyek


@pytest.fixture
def client():
    return TestClient(app)


def test_get_projects_includes_data_label_contoh(client):
    res = client.get("/api/projects")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) > 0
    first = data[0]
    assert "nama_proyek" in first
    assert "progres_persen" in first
    assert "status" in first
    assert "dampak" in first
    assert first["data_label"] in ("contoh", "nyata")


def test_geocode_ambiguous_returns_multiple_candidates(client):
    mock_payload = [
        {
            "display_name": "Deket, Lamongan, Jawa Timur, Indonesia",
            "name": "Deket",
            "lat": "-7.1155",
            "lon": "112.4631",
            "type": "administrative",
            "importance": 0.65,
        },
        {
            "display_name": "Deket Kulon, Deket, Lamongan, Jawa Timur, Indonesia",
            "name": "Deket Kulon",
            "lat": "-7.1120",
            "lon": "112.4550",
            "type": "village",
            "importance": 0.45,
        },
    ]

    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.json = lambda: mock_payload

    with patch("app.routers.route_finder.httpx.AsyncClient.get", return_value=mock_resp):
        res = client.get("/api/geocode?q=Deket")

    assert res.status_code == 200
    body = res.json()
    assert body["is_ambiguous"] is True
    assert len(body["results"]) == 2
    assert "Pilih titik" in (body["message"] or "")


def test_routes_deket_to_turi_preserves_endpoints_and_factual_descriptions(client):
    """
    Kasus utama: 'Deket, dekat perbatasan Gresik' -> 'Turi' sambil menghindari proyek ID 2.
    Memastikan:
    1. Titik asal & tujuan TIDAK berubah menjadi proyek yang dihindari.
    2. Rute duplikat disaring (hanya 2 rute berbeda, tidak dipaksa 3).
    3. Rute yang lebih jauh TIDAK pernah disebut 'lebih pendek' / 'terpendek'.
    4. Profil motor tanpa OSRM_MOTOR_URL menampilkan catatan jujur.
    """
    db = SessionLocal()
    try:
        proj_deket = db.query(Proyek).filter(Proyek.id == 2).first()
        assert proj_deket is not None
        p_lat = float(proj_deket.latitude)
        p_lng = float(proj_deket.longitude)
    finally:
        db.close()

    # Rute A: menghindari titik proyek (melambung ke utara), lebih jauh tapi tidak kena proyek
    route_avoid = {
        "distance": 11500.0,
        "duration": 960.0,
        "geometry": {
            "coordinates": [
                [112.4780, -7.1180],
                [112.4950, -7.0950],
                [112.4900, -7.0550],
                [112.4050, -7.0600],
                [112.3920, -7.0820],
            ]
        },
        "legs": [
            {
                "steps": [
                    {"name": "Jalan Lingkar Utara Lamongan", "distance": 7500.0, "duration": 600.0, "maneuver": {"type": "depart"}},
                    {"name": "Jalan Raya Turi", "distance": 4000.0, "duration": 360.0, "maneuver": {"type": "turn", "modifier": "left"}},
                ]
            }
        ],
    }
    # Rute B: melewati tepat di titik proyek Deket, lebih pendek
    route_cross = {
        "distance": 9200.0,
        "duration": 900.0,
        "geometry": {
            "coordinates": [
                [112.4780, -7.1180],
                [p_lng, p_lat],
                [112.3920, -7.0820],
            ]
        },
        "legs": [
            {
                "steps": [
                    {"name": "Jalan Raya Deket - Pantura", "distance": 5200.0, "duration": 500.0, "maneuver": {"type": "depart"}},
                    {"name": "Jalan Raya Turi", "distance": 4000.0, "duration": 400.0, "maneuver": {"type": "turn", "modifier": "right"}},
                ]
            }
        ],
    }
    # Rute C: duplikat dari rute A (harus disaring sehingga hasil tetap 2 rute)
    route_dup = {
        **route_avoid,
        "distance": 11520.0,
    }

    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.json = lambda: {"routes": [route_cross, route_avoid, route_dup]}

    payload = {
        "origin": {"lat": -7.1180, "lng": 112.4780, "label": "Deket, dekat perbatasan Gresik"},
        "destination": {"lat": -7.0820, "lng": 112.3920, "label": "Turi"},
        "vehicle": "motor",
        "avoid_project_ids": [2],
    }

    with patch("app.routers.route_finder.httpx.AsyncClient.get", return_value=mock_resp), \
         patch("app.routers.route_finder._generate_grounded_ai_advice", new_callable=AsyncMock, return_value="Gunakan jalur utara untuk menghindari area proyek Deket."):
        res = client.post("/api/routes", json=payload)

    assert res.status_code == 200
    body = res.json()

    # 1. Asal & tujuan persis sesuai input pengguna
    assert body["origin"]["label"] == "Deket, dekat perbatasan Gresik"
    assert body["destination"]["label"] == "Turi"
    assert body["origin"]["lat"] == pytest.approx(-7.1180)
    assert body["destination"]["lat"] == pytest.approx(-7.0820)

    # 2. Deduplikasi: hanya 2 rute unik
    assert len(body["routes"]) == 2

    # 3. Rute yang direkomendasikan adalah yang menghindari proyek ID 2
    rec = body["routes"][0]
    alt = body["routes"][1]
    assert rec["is_recommended"] is True
    assert rec["avoids_selected_projects"] is True
    assert rec["distance_km"] == pytest.approx(11.5)
    assert "Jalan Lingkar Utara Lamongan" in rec["title"]
    # Karena lebih jauh dari 9.2 km, TIDAK boleh diklaim sebagai "lebih pendek" atau "jarak terpendek"
    assert "lebih pendek" not in rec["description"].lower()
    assert "jarak terpendek" not in rec["description"].lower()
    assert "lebih jauh 2.3 km" in rec["description"].lower()

    # 4. Rute kedua benar-benar memotong proyek ID 2
    assert alt["avoids_selected_projects"] is False
    assert any(p["id"] == 2 and p["dampak"] in ("ditutup", "buka-tutup") for p in alt["impacted_projects"])

    # 5. Catatan jujur profil motor fallback ke demo mobil
    assert body["profile_source"] == "osrm_demo_car_fallback"
    assert body["profile_note"] is not None
    assert "motor" in body["profile_note"].lower()
    assert "resmi" not in rec["description"].lower()
    assert "terverifikasi" not in rec["description"].lower()


def test_parse_route_intent_extracts_origin_dest_vehicle_and_reply(client):
    mock_groq_resp = AsyncMock()
    mock_groq_resp.status_code = 200
    mock_groq_resp.json = lambda: {
        "choices": [
            {
                "message": {
                    "content": '{"origin_query": "Deket", "destination_query": "Turi", "vehicle": "motor", "avoid_project_ids": [2], "needs_clarification": false, "reply": "Saya cari rute motor dari Deket ke Turi sambil menghindari proyek Deket."}'
                }
            }
        ]
    }

    with patch("app.routers.route_finder.httpx.AsyncClient.post", return_value=mock_groq_resp), \
         patch("app.routers.route_finder.settings.GROQ_API_KEY", "test-key"):
        res = client.post(
            "/api/routes/parse-intent",
            json={"message": "mau ke Turi dari Deket naik motor menghindari proyek Deket"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["origin_query"] == "Deket"
    assert body["destination_query"] == "Turi"
    assert body["vehicle"] == "motor"
    assert body["needs_clarification"] is False
    assert body["llm_used"] is True
    assert body["reply"] == "Baik, saya carikan rute motor dari Deket ke Turi."


def test_parse_route_intent_reversed_order_does_not_block_without_vehicle(client):
    """'mau ke turi dari modo' tanpa kendaraan tetap harus langsung jalan (needs_clarification=False)."""
    mock_groq_resp = AsyncMock()
    mock_groq_resp.status_code = 200
    mock_groq_resp.json = lambda: {
        "choices": [
            {
                "message": {
                    "content": '{"origin_query": "Modo", "destination_query": "Turi", "vehicle": null, "avoid_project_ids": [], "needs_clarification": true, "reply": "Baik, Anda ingin menuju Turi dari Modo. Apakah ada preferensi kendaraan?"}'
                }
            }
        ]
    }

    with patch("app.routers.route_finder.httpx.AsyncClient.post", return_value=mock_groq_resp), \
         patch("app.routers.route_finder.settings.GROQ_API_KEY", "test-key"):
        res = client.post(
            "/api/routes/parse-intent",
            json={"message": "mau ke turi dari modo"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["origin_query"] == "Modo"
    assert body["destination_query"] == "Turi"
    assert body["needs_clarification"] is False
    assert body["reply"] == "Baik, saya carikan rute dari Modo ke Turi."


def test_geocode_filters_out_non_lamongan_and_deduplicates(client):
    """Pencarian 'sidorejo' harus membuang Bojonegoro dan menggabungkan duplikat di Lamongan."""
    mock_payload = [
        {
            "display_name": "Sidorejo, Lamongan, Jawa Timur, 62211, Indonesia",
            "name": "Sidorejo",
            "lat": "-7.1180",
            "lon": "112.4190",
            "type": "suburb",
            "importance": 0.6,
            "address": {"county": "Lamongan"},
        },
        {
            "display_name": "Sidorejo, Bojonegoro, Jawa Timur, 62275, Indonesia",
            "name": "Sidorejo",
            "lat": "-7.1550",
            "lon": "112.0120",
            "type": "village",
            "importance": 0.55,
            "address": {"county": "Bojonegoro"},
        },
        {
            "display_name": "Sidorejo, Lamongan, Jawa Timur, Indonesia",
            "name": "Sidorejo",
            "lat": "-7.1182",
            "lon": "112.4191",
            "type": "suburb",
            "importance": 0.5,
            "address": {"county": "Lamongan"},
        },
    ]

    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.json = lambda: mock_payload

    with patch("app.routers.route_finder.httpx.AsyncClient.get", return_value=mock_resp):
        res = client.get("/api/geocode?q=sidorejo")

    assert res.status_code == 200
    body = res.json()
    assert len(body["results"]) == 1
    assert "Lamongan" in body["results"][0]["display_name"]
    assert "Bojonegoro" not in body["results"][0]["display_name"]
    assert body["is_ambiguous"] is False


def test_parse_route_intent_normalizes_descriptive_border_phrases(client):
    """'dari pucuk mau ke deket perbatasan gresik' harus dinormalisasi menjadi Pucuk -> Deket agar Nominatim ketemu."""
    mock_groq_resp = AsyncMock()
    mock_groq_resp.status_code = 200
    mock_groq_resp.json = lambda: {
        "choices": [
            {
                "message": {
                    "content": '{"origin_query": "daerah Pucuk", "destination_query": "deket perbatasan gresik", "vehicle": null, "avoid_project_ids": [], "needs_clarification": false, "reply": "Baik."}'
                }
            }
        ]
    }

    with patch("app.routers.route_finder.httpx.AsyncClient.post", return_value=mock_groq_resp), \
         patch("app.routers.route_finder.settings.GROQ_API_KEY", "test-key"):
        res = client.post(
            "/api/routes/parse-intent",
            json={"message": "dari pucuk mau ke deket perbatasan gresik"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["origin_query"] == "Pucuk"
    assert body["destination_query"] == "deket"
    assert body["needs_clarification"] is False
    assert body["reply"] == "Baik, saya carikan rute dari Pucuk ke deket."


def test_routes_duration_differs_by_vehicle_mode(client):
    """Jalan kaki, motor, dan mobil harus punya estimasi waktu yang berbeda dan realistis."""
    mock_route = {
        "distance": 10000.0,  # 10 km
        "duration": 900.0,    # 15 menit (OSRM driving)
        "geometry": {
            "coordinates": [
                [112.4000, -7.1100],
                [112.4900, -7.1100],
            ]
        },
        "legs": [{"steps": [{"name": "Jalan Raya Lamongan", "distance": 10000.0, "duration": 900.0, "maneuver": {"type": "depart"}}]}],
    }
    mock_resp = AsyncMock()
    mock_resp.status_code = 200
    mock_resp.json = lambda: {"routes": [mock_route]}

    base_payload = {
        "origin": {"lat": -7.1100, "lng": 112.4000, "label": "Pucuk"},
        "destination": {"lat": -7.1100, "lng": 112.4900, "label": "Deket"},
        "avoid_project_ids": [],
    }

    durations = {}
    with patch("app.routers.route_finder.httpx.AsyncClient.get", return_value=mock_resp), \
         patch("app.routers.route_finder._generate_grounded_ai_advice", new_callable=AsyncMock, return_value=None):
        for v in ("jalan_kaki", "motor", "mobil"):
            res = client.post("/api/routes", json={**base_payload, "vehicle": v})
            assert res.status_code == 200
            durations[v] = res.json()["routes"][0]["duration_min"]

    assert durations["jalan_kaki"] > durations["mobil"] > durations["motor"]
    assert durations["jalan_kaki"] >= 120  # 10 km jalan kaki ~ 133 menit
    assert 20 <= durations["mobil"] <= 30  # 10 km mobil realistis Lamongan ~ 25 mnt (OSRM 15 mnt terlalu cepat)


def test_parse_route_intent_deket_ke_mantup_recovers_origin(client):
    """'deket ke mantup' tetap harus mengenali 'deket' sebagai Kecamatan Deket meski LLM mengira kata 'dekat'."""
    mock_groq_resp = AsyncMock()
    mock_groq_resp.status_code = 200
    mock_groq_resp.json = lambda: {
        "choices": [
            {
                "message": {
                    "content": '{"origin_query": null, "destination_query": "Mantup", "vehicle": null, "avoid_project_ids": [], "needs_clarification": true, "reply": "Mohon sebutkan asal Anda."}'
                }
            }
        ]
    }

    with patch("app.routers.route_finder.httpx.AsyncClient.post", return_value=mock_groq_resp), \
         patch("app.routers.route_finder.settings.GROQ_API_KEY", "test-key"):
        res = client.post(
            "/api/routes/parse-intent",
            json={"message": "deket ke mantup"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["origin_query"].lower() == "deket"
    assert body["destination_query"] == "Mantup"
    assert body["needs_clarification"] is False
    assert body["reply"] == "Baik, saya carikan rute dari deket ke Mantup."
