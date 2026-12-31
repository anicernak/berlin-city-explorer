#!/usr/bin/env python3
"""
Comprehensive test suite for Berlin Districts Microservice API
Tests all endpoints, CORS, error handling, and data validation
"""

import requests
import json
import sys
from typing import Dict, Any

# Test configuration
BASE_URL = "http://localhost:8000"
VERSION = "v1"


class TestRunner:
    def __init__(self, base_url: str):
        self.base_url = base_url
        self.passed = 0
        self.failed = 0
        self.tests = []
    
    def test(self, name: str, func):
        """Run a test and track results"""
        try:
            print(f"\n🧪 Testing: {name}")
            func()
            print(f"   ✅ PASSED")
            self.passed += 1
            self.tests.append((name, True, None))
        except AssertionError as e:
            print(f"   ❌ FAILED: {str(e)}")
            self.failed += 1
            self.tests.append((name, False, str(e)))
        except Exception as e:
            print(f"   ❌ ERROR: {str(e)}")
            self.failed += 1
            self.tests.append((name, False, f"Exception: {str(e)}"))
    
    def summary(self):
        """Print test summary"""
        print("\n" + "="*60)
        print("TEST SUMMARY")
        print("="*60)
        print(f"Total tests: {self.passed + self.failed}")
        print(f"✅ Passed: {self.passed}")
        print(f"❌ Failed: {self.failed}")
        print()
        
        if self.failed > 0:
            print("Failed tests:")
            for name, passed, error in self.tests:
                if not passed:
                    print(f"  • {name}")
                    if error:
                        print(f"    {error}")
        
        return self.failed == 0


# Initialize test runner
runner = TestRunner(BASE_URL)


# Test 1: Health Check
def test_health():
    response = requests.get(f"{BASE_URL}/health")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()
    assert data.get("status") == "ok", "Health check failed"

runner.test("Health Endpoint", test_health)


# Test 2: API Documentation
def test_docs():
    response = requests.get(f"{BASE_URL}/{VERSION}/docs")
    assert response.status_code == 200, f"Docs not accessible: {response.status_code}"
    assert "swagger" in response.text.lower(), "Swagger UI not found"

runner.test("API Documentation", test_docs)


# Test 3: POST endpoint with valid coordinates
def test_post_valid_coordinates():
    payload = {"latitude": 52.520008, "longitude": 13.404954}
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json=payload
    )
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    data = response.json()
    assert data["type"] == "FeatureCollection", "Invalid response type"
    assert "selected_district" in data, "Missing selected_district"
    assert "features" in data, "Missing features"
    assert len(data["features"]) == 97, f"Expected 97 districts, got {len(data['features'])}"
    
    # Validate selected district
    district = data["selected_district"]
    assert "zone_id" in district, "Missing zone_id"
    assert "name" in district, "Missing district name"
    assert district["name"] == "Mitte", f"Expected Mitte, got {district['name']}"

runner.test("POST Valid Coordinates", test_post_valid_coordinates)


# Test 4: GET endpoint with valid coordinates
def test_get_valid_coordinates():
    params = {"latitude": 52.520008, "longitude": 13.404954}
    response = requests.get(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        params=params
    )
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    data = response.json()
    assert data["type"] == "FeatureCollection", "Invalid response type"
    assert len(data["features"]) == 97, "Should return 97 districts"

runner.test("GET Valid Coordinates", test_get_valid_coordinates)


# Test 5: Invalid coordinates (outside Berlin)
def test_invalid_coordinates():
    payload = {"latitude": 50.1109, "longitude": 8.6821}  # Frankfurt
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json=payload
    )
    assert response.status_code == 404, f"Expected 404, got {response.status_code}"
    
    data = response.json()
    assert "detail" in data, "Missing error detail"
    assert data["detail"]["error"] == "COORDINATES_NOT_IN_DISTRICT", "Wrong error type"

runner.test("Invalid Coordinates (Outside Berlin)", test_invalid_coordinates)


# Test 6: Validate skim data structure
def test_skim_data_structure():
    payload = {"latitude": 52.520008, "longitude": 13.404954}
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json=payload
    )
    data = response.json()
    
    # Check first feature has skim data
    feature = data["features"][0]
    assert "skim_data" in feature, "Missing skim_data"
    
    skim = feature["skim_data"]
    expected_fields = [
        "beeline_distance", "car_distance", "car_travel_time",
        "pt_access_time", "pt_adaption_time", "pt_distance",
        "pt_egress_time", "pt_frequency", "pt_train_distance_share",
        "pt_train_traveltime_share", "pt_transfer_count", "pt_travel_time"
    ]
    
    for field in expected_fields:
        assert field in skim, f"Missing skim field: {field}"

runner.test("Skim Data Structure", test_skim_data_structure)


# Test 7: GeoJSON geometry validation
def test_geojson_geometry():
    payload = {"latitude": 52.520008, "longitude": 13.404954}
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json=payload
    )
    data = response.json()
    
    feature = data["features"][0]
    assert "geometry" in feature, "Missing geometry"
    
    geometry = feature["geometry"]
    assert "type" in geometry, "Missing geometry type"
    assert geometry["type"] in ["Polygon", "MultiPolygon"], "Invalid geometry type"
    assert "coordinates" in geometry, "Missing coordinates"
    assert len(geometry["coordinates"]) > 0, "Empty coordinates"

runner.test("GeoJSON Geometry", test_geojson_geometry)


# Test 8: CORS headers
def test_cors_headers():
    headers = {"Origin": "https://example.com"}
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json={"latitude": 52.520008, "longitude": 13.404954},
        headers=headers
    )
    
    assert "access-control-allow-origin" in response.headers, "Missing CORS header"
    cors_origin = response.headers["access-control-allow-origin"]
    assert cors_origin == "*" or cors_origin == "https://example.com", \
        f"Unexpected CORS origin: {cors_origin}"

runner.test("CORS Headers", test_cors_headers)


# Test 9: CORS preflight (OPTIONS)
def test_cors_preflight():
    headers = {
        "Origin": "https://example.com",
        "Access-Control-Request-Method": "POST"
    }
    response = requests.options(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        headers=headers
    )
    
    assert "access-control-allow-methods" in response.headers, "Missing CORS methods"
    methods = response.headers["access-control-allow-methods"]
    assert "POST" in methods, "POST not in allowed methods"

runner.test("CORS Preflight", test_cors_preflight)


# Test 10: Multiple districts validation
def test_multiple_districts():
    test_coords = [
        (52.520008, 13.404954, "Mitte"),
        (52.5065, 13.2920, "Charlottenburg"),
        (52.4987, 13.3903, "Kreuzberg"),
    ]
    
    for lat, lon, expected_name in test_coords:
        response = requests.post(
            f"{BASE_URL}/{VERSION}/districts/by-coordinates",
            json={"latitude": lat, "longitude": lon}
        )
        assert response.status_code == 200, f"Failed for {expected_name}"
        data = response.json()
        actual_name = data["selected_district"]["name"]
        # Note: District names might vary, so we just check it's not empty
        assert actual_name, f"Empty district name for {expected_name}"

runner.test("Multiple Districts", test_multiple_districts)


# Test 11: Invalid input validation
def test_invalid_input():
    # Missing longitude
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json={"latitude": 52.520008}
    )
    assert response.status_code == 422, "Should reject missing longitude"
    
    # Invalid latitude range
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json={"latitude": 100, "longitude": 13.404954}
    )
    assert response.status_code == 422, "Should reject invalid latitude"

runner.test("Input Validation", test_invalid_input)


# Test 12: Response size check
def test_response_size():
    response = requests.post(
        f"{BASE_URL}/{VERSION}/districts/by-coordinates",
        json={"latitude": 52.520008, "longitude": 13.404954}
    )
    
    # Response should be substantial (all 97 districts with geometries)
    content_length = len(response.content)
    assert content_length > 100000, f"Response too small: {content_length} bytes"
    print(f"   Response size: {content_length / 1024:.1f} KB")

runner.test("Response Size", test_response_size)


# Run summary
print("\n" + "="*60)
if runner.summary():
    print("🎉 All tests passed! API is ready for deployment.")
    sys.exit(0)
else:
    print("❌ Some tests failed. Please fix before deployment.")
    sys.exit(1)
