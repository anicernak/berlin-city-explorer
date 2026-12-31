"""Service for handling Berlin district and skim data operations"""

import json
import os
from pathlib import Path
from typing import Optional, Dict, List, Tuple
import pandas as pd
from shapely.geometry import Point, shape


class DistrictService:
    """Service class for district and skim data operations"""
    
    def __init__(self):
        """Initialize the service with data paths"""
        self.base_path = Path(__file__).parent.parent / "public"
        self.geojson_path = self.base_path / "BerlinRBS_Ortsteile_2017.geojson"
        self.skims_path = self.base_path / "skims"
        
        # Load GeoJSON data
        with open(self.geojson_path, 'r', encoding='utf-8') as f:
            self.geojson_data = json.load(f)
        
        # Load all skim data
        self.skim_data = self._load_skim_data()
        
    def _load_skim_data(self) -> Dict[str, pd.DataFrame]:
        """Load all skim CSV files into DataFrames"""
        skim_files = {
            'beeline_distances': 'beeline_distances.csv',
            'car_distances': 'car_distances.csv',
            'car_travel_times': 'car_travel_times.csv',
            'pt_access_times': 'pt_access_times.csv',
            'pt_adaptiontimes': 'pt_adaptiontimes.csv',
            'pt_distances': 'pt_distances.csv',
            'pt_egress_times': 'pt_egress_times.csv',
            'pt_frequencies': 'pt_frequencies.csv',
            'pt_train_distance_shares': 'pt_train_distance_shares.csv',
            'pt_train_traveltime_shares': 'pt_train_traveltime_shares.csv',
            'pt_transfer_counts': 'pt_transfer_counts.csv',
            'pt_travel_times': 'pt_travel_times.csv',
        }
        
        skim_data = {}
        for key, filename in skim_files.items():
            file_path = self.skims_path / filename
            if file_path.exists():
                # Read CSV with semicolon delimiter
                df = pd.read_csv(file_path, sep=';')
                skim_data[key] = df
        
        return skim_data
    
    def find_district_by_coordinates(self, latitude: float, longitude: float) -> Optional[Tuple[Dict, int]]:
        """
        Find the district containing the given coordinates
        
        Args:
            latitude: Latitude coordinate
            longitude: Longitude coordinate
            
        Returns:
            Tuple of (district_feature, zone_id) if found, None otherwise
        """
        point = Point(longitude, latitude)
        
        for feature in self.geojson_data['features']:
            polygon = shape(feature['geometry'])
            if polygon.contains(point):
                # Extract zone ID from the schlüssel property
                schlussel = feature['properties'].get('schlüssel', '')
                # The zone ID appears to be in the properties
                # We need to map this to the zone IDs used in skim data (88, 89, 90, etc.)
                # For now, we'll use OBJECTID as zone ID
                zone_id = feature['properties'].get('OBJECTID')
                return (feature, zone_id)
        
        return None
    
    def get_skim_data_for_zone(self, from_zone: int, to_zone: int) -> Dict[str, Optional[float]]:
        """
        Get skim data from one zone to another
        
        Args:
            from_zone: Source zone ID
            to_zone: Destination zone ID
            
        Returns:
            Dictionary containing all skim values
        """
        skim_values = {}
        
        skim_mapping = {
            'beeline_distance': 'beeline_distances',
            'car_distance': 'car_distances',
            'car_travel_time': 'car_travel_times',
            'pt_access_time': 'pt_access_times',
            'pt_adaption_time': 'pt_adaptiontimes',
            'pt_distance': 'pt_distances',
            'pt_egress_time': 'pt_egress_times',
            'pt_frequency': 'pt_frequencies',
            'pt_train_distance_share': 'pt_train_distance_shares',
            'pt_train_traveltime_share': 'pt_train_traveltime_shares',
            'pt_transfer_count': 'pt_transfer_counts',
            'pt_travel_time': 'pt_travel_times',
        }
        
        for skim_key, df_key in skim_mapping.items():
            if df_key in self.skim_data:
                df = self.skim_data[df_key]
                # Find the row where FROM matches from_zone and TO matches to_zone
                row = df[(df['FROM'] == from_zone) & (df['TO'] == to_zone)]
                if not row.empty:
                    skim_values[skim_key] = float(row['VALUE'].iloc[0])
                else:
                    skim_values[skim_key] = None
            else:
                skim_values[skim_key] = None
        
        return skim_values
    
    def get_all_districts_with_skim_data(self, selected_zone_id: int) -> List[Dict]:
        """
        Get all districts with their skim data relative to the selected zone
        
        Args:
            selected_zone_id: The zone ID of the selected district
            
        Returns:
            List of district features with skim data
        """
        enriched_features = []
        
        for feature in self.geojson_data['features']:
            zone_id = feature['properties'].get('OBJECTID')
            
            # Get skim data from selected zone to this zone
            skim_data = self.get_skim_data_for_zone(selected_zone_id, zone_id)
            
            # Create enriched feature
            enriched_feature = {
                'type': 'Feature',
                'geometry': feature['geometry'],
                'properties': feature['properties'],
                'skim_data': skim_data
            }
            
            enriched_features.append(enriched_feature)
        
        return enriched_features


# Global instance
district_service = DistrictService()
