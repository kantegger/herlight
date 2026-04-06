import type { MapProvider, LatLng, GeocodingResult, DistanceResult } from '../interfaces/map.js';

/**
 * Basic Map Provider — uses Haversine formula for distance calculation.
 * No external API required. Geocoding returns coordinates only (no address resolution).
 * For address resolution, integrate Amap, Tencent Maps, or Google Maps.
 */
export class BasicMapProvider implements MapProvider {
  async reverseGeocode(lat: number, lng: number): Promise<GeocodingResult> {
    // No external API — return coordinates only
    return { latitude: lat, longitude: lng };
  }

  async geocode(_address: string): Promise<GeocodingResult> {
    throw new Error('Geocoding requires a map provider with API access (amap, tencent, google). Configure MAP_PROVIDER in .env');
  }

  async getDistance(from: LatLng, to: LatLng, _mode?: 'walking' | 'driving'): Promise<DistanceResult> {
    const meters = haversineDistance(from, to);
    // Rough walking speed estimate: 5 km/h = 1.39 m/s
    const durationSeconds = Math.round(meters / 1.39);
    return { distanceMeters: Math.round(meters), durationSeconds };
  }

  getNavigationUrl(from: LatLng, to: LatLng): string {
    // Generic geo: URI that works with most map apps
    return `geo:${to.latitude},${to.longitude}?q=${to.latitude},${to.longitude}&saddr=${from.latitude},${from.longitude}`;
  }
}

/** Haversine formula for great-circle distance between two points */
function haversineDistance(a: LatLng, b: LatLng): number {
  const R = 6371000; // Earth's radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h = sinDLat * sinDLat + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}
