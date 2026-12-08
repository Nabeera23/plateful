/**
 * Navigation links. These open Google Maps (app on phones, website on
 * desktop) using its public URL format, so no API key is needed.
 * https://developers.google.com/maps/documentation/urls/get-started
 */

export type Place = {
  address: string;
  lat?: number | null;
  lng?: number | null;
};

function toQuery(place: Place) {
  return place.lat != null && place.lng != null ? `${place.lat},${place.lng}` : place.address;
}

/** Turn by turn directions from the rider's current location to a place. */
export function directionsTo(place: Place) {
  const params = new URLSearchParams({ api: "1", destination: toQuery(place), travelmode: "driving" });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** The full route: kitchen pickup to customer dropoff. */
export function routeBetween(from: Place, to: Place) {
  const params = new URLSearchParams({
    api: "1",
    origin: toQuery(from),
    destination: toQuery(to),
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Small map preview from OpenStreetMap (free, no key). Only available
 * when the address has coordinates.
 */
export function osmEmbedUrl(lat: number, lng: number) {
  const d = 0.008;
  const bbox = [lng - d, lat - d, lng + d, lat + d].map((n) => n.toFixed(5)).join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
}

/** A tel: link with spaces and dashes removed. */
export function telLink(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
