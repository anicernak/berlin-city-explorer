"""
Example script demonstrating the Berlin Districts Microservice API

This script shows how to:
1. Test coordinates within a Berlin district
2. Test coordinates outside Berlin
3. Process the response data
"""

import requests
import json

# Base URL for the API
BASE_URL = "http://localhost:8000"

def test_coordinates(lat: float, lon: float, description: str):
    """Test the API with given coordinates"""
    print(f"\n{'='*60}")
    print(f"Testing: {description}")
    print(f"Coordinates: ({lat}, {lon})")
    print(f"{'='*60}")
    
    # Using POST endpoint
    url = f"{BASE_URL}/v1/districts/by-coordinates"
    payload = {
        "latitude": lat,
        "longitude": lon
    }
    
    try:
        response = requests.post(url, json=payload)
        
        if response.status_code == 200:
            data = response.json()
            selected = data['selected_district']
            print(f"\n✓ SUCCESS")
            print(f"Selected District: {selected['name']} (Zone ID: {selected['zone_id']})")
            print(f"Total Districts: {len(data['features'])}")
            
            # Show sample skim data for one district
            if data['features']:
                sample = data['features'][0]
                print(f"\nSample Skim Data to {sample['properties']['name']}:")
                if sample.get('skim_data'):
                    for key, value in list(sample['skim_data'].items())[:5]:
                        print(f"  {key}: {value}")
                    print("  ...")
        
        elif response.status_code == 404:
            error = response.json()['detail']
            print(f"\n✗ ERROR: {error['error']}")
            print(f"Message: {error['message']}")
        
        else:
            print(f"\n✗ UNEXPECTED ERROR: {response.status_code}")
            print(response.text)
    
    except requests.exceptions.ConnectionError:
        print(f"\n✗ CONNECTION ERROR")
        print("Make sure the API is running at http://localhost:8000")
    except Exception as e:
        print(f"\n✗ ERROR: {str(e)}")


def test_with_get_request(lat: float, lon: float, description: str):
    """Test the API using GET endpoint with query parameters"""
    print(f"\n{'='*60}")
    print(f"Testing (GET): {description}")
    print(f"Coordinates: ({lat}, {lon})")
    print(f"{'='*60}")
    
    # Using GET endpoint
    url = f"{BASE_URL}/v1/districts/by-coordinates"
    params = {
        "latitude": lat,
        "longitude": lon
    }
    
    try:
        response = requests.get(url, params=params)
        
        if response.status_code == 200:
            data = response.json()
            selected = data['selected_district']
            print(f"\n✓ SUCCESS")
            print(f"Selected District: {selected['name']} (Zone ID: {selected['zone_id']})")
        elif response.status_code == 404:
            error = response.json()['detail']
            print(f"\n✗ ERROR: {error['error']}")
    
    except requests.exceptions.ConnectionError:
        print(f"\n✗ CONNECTION ERROR")
        print("Make sure the API is running at http://localhost:8000")
    except Exception as e:
        print(f"\n✗ ERROR: {str(e)}")


if __name__ == "__main__":
    print("Berlin Districts Microservice API - Example Client")
    print("="*60)
    
    # Test 1: Berlin city center (Mitte)
    test_coordinates(52.520008, 13.404954, "Berlin City Center (Brandenburger Tor)")
    
    # Test 2: Berlin Charlottenburg
    test_coordinates(52.5065, 13.2920, "Charlottenburg")
    
    # Test 3: Berlin Kreuzberg
    test_coordinates(52.4987, 13.3903, "Kreuzberg")
    
    # Test 4: Coordinates outside Berlin (should fail)
    test_coordinates(50.1109, 8.6821, "Frankfurt (Outside Berlin)")
    
    # Test 5: Using GET request
    test_with_get_request(52.520008, 13.404954, "Berlin Center with GET")
    
    print("\n" + "="*60)
    print("Testing complete!")
