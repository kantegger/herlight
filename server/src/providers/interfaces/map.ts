/**
 * Map / Geocoding Provider Interface
 *
 * Default: basic PostGIS distance calculation (no external API needed).
 * Production: integrate with Amap, Tencent Maps, Google Maps for
 * reverse geocoding, routing, and address resolution.
 */
export interface MapProvider {
  /** Reverse geocode: coordinates → human-readable address */
  reverseGeocode(lat: number, lng: number): Promise<GeocodingResult>;

  /** Forward geocode: address → coordinates */
  geocode(address: string): Promise<GeocodingResult>;

  /** Calculate walking/driving distance between two points */
  getDistance(from: LatLng, to: LatLng, mode?: 'walking' | 'driving'): Promise<DistanceResult>;

  /** Get navigation/routing URL that can be opened in user's preferred map app */
  getNavigationUrl(from: LatLng, to: LatLng): string;
}

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface GeocodingResult {
  latitude: number;
  longitude: number;
  address?: string;
  city?: string;
  district?: string;
}

export interface DistanceResult {
  /** Distance in meters */
  distanceMeters: number;
  /** Estimated duration in seconds */
  durationSeconds?: number;
}
