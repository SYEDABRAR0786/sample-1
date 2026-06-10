/**
 * Haversine formula — calculates the great-circle distance between two GPS coordinates.
 * @param {number} lat1 Latitude of point 1 (decimal degrees)
 * @param {number} lng1 Longitude of point 1 (decimal degrees)
 * @param {number} lat2 Latitude of point 2 (decimal degrees)
 * @param {number} lng2 Longitude of point 2 (decimal degrees)
 * @returns {number} Distance in metres
 */
function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000; // Earth radius in metres
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // metres
}

module.exports = { haversineDistance };
