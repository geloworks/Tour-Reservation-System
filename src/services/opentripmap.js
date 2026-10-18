const API_BASE_URL = "https://api.opentripmap.com/0.1/en";

const apiKey = import.meta.env.VITE_OPENTRIPMAP_API_KEY;

function requireApiKey() {
  if (!apiKey) {
    throw new Error(
      "OpenTripMap API key is missing. Add VITE_OPENTRIPMAP_API_KEY to .env.local.",
    );
  }

  return apiKey;
}

export async function searchPlacesByName(name) {
  const query = name.trim();

  if (!query) {
    return [];
  }

  const params = new URLSearchParams({
    name: query,
    apikey: requireApiKey(),
  });

  const response = await fetch(
    `${API_BASE_URL}/places/geoname?${params.toString()}`,
  );

  if (!response.ok) {
    throw new Error(`OpenTripMap request failed with status ${response.status}.`);
  }

  const result = await response.json();
  if (!result || typeof result !== "object") {
    return [];
  }

  const normalizedResult = Array.isArray(result)
    ? result
    : [
        {
          ...result,
          point: result.point || {
            lat: result.lat,
            lon: result.lon,
          },
        },
      ];

  return normalizedResult;
}

export async function getNearbyPlaces({
  latitude,
  longitude,
  radius = 5000,
  limit = 20,
}) {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    radius: String(radius),
    limit: String(limit),
    kinds: "interesting_places",
    format: "json",
    apikey: requireApiKey(),
  });

  const response = await fetch(
    `${API_BASE_URL}/places/radius?${params.toString()}`,
  );

  if (!response.ok) {
    throw new Error(`OpenTripMap request failed with status ${response.status}.`);
  }

  return response.json();
}

export async function getPlaceDetails(xid) {
  if (!xid) {
    throw new Error("An OpenTripMap place ID is required.");
  }

  const params = new URLSearchParams({
    apikey: requireApiKey(),
  });

  const response = await fetch(
    `${API_BASE_URL}/places/xid/${encodeURIComponent(xid)}?${params.toString()}`,
  );

  if (!response.ok) {
    throw new Error(`OpenTripMap request failed with status ${response.status}.`);
  }

  return response.json();
}

export async function getNearbyPlaceDetails(places) {
  const detailedPlaces = await Promise.allSettled(
    places.map(async (place) => {
      if (!place.xid) return place;
      const details = await getPlaceDetails(place.xid);
      return { ...place, ...details };
    }),
  );

  return detailedPlaces.map((result, index) => {
    if (result.status === "fulfilled") {
      return result.value;
    }

    console.error(
      `Unable to load details for OpenTripMap place ${places[index]?.xid || "unknown"}:`,
      result.reason,
    );
    return places[index];
  });
}