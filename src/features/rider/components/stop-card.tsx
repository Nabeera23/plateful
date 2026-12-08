import { MapPin, Navigation, Phone, Store } from "lucide-react";
import { Card } from "@/components/ui/card";
import { directionsTo, osmEmbedUrl, telLink } from "@/lib/maps";
import { cn } from "@/lib/utils";

/** Pickup or dropoff stop with call and navigate buttons. */
export function StopCard({
  kind,
  name,
  address,
  phone,
  lat,
  lng,
  highlight = false,
  showMap = false,
}: {
  kind: "pickup" | "dropoff";
  name: string;
  address: string;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  highlight?: boolean;
  showMap?: boolean;
}) {
  const Icon = kind === "pickup" ? Store : MapPin;
  const hasCoords = lat != null && lng != null;

  return (
    <Card className={cn("overflow-hidden", highlight && "ring-2 ring-sage-400")}>
      {showMap && hasCoords ? (
        <iframe
          title={`Map of ${kind === "pickup" ? "pickup" : "delivery"} location`}
          src={osmEmbedUrl(lat, lng)}
          className="h-36 w-full border-0 bg-cream-100"
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      ) : null}
      <div className="p-5">
        <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-ink-500 uppercase">
          <Icon className="size-4 text-sage-600" />
          {kind === "pickup" ? "Pickup from chef" : "Deliver to customer"}
        </p>
        <p className="mt-2 text-lg font-semibold text-ink-900">{name}</p>
        <p className="mt-0.5 text-ink-700">{address}</p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {phone ? (
            <a
              href={telLink(phone)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-forest-700/25 bg-white font-semibold text-forest-700 hover:bg-cream-100"
            >
              <Phone className="size-4" /> Call
            </a>
          ) : (
            <span className="inline-flex h-12 items-center justify-center rounded-full bg-cream-100 text-sm text-ink-400">
              No phone
            </span>
          )}
          <a
            href={directionsTo({ address, lat, lng })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-sage-400 font-semibold text-forest-900 hover:bg-sage-500 hover:text-cream-50"
          >
            <Navigation className="size-4" /> Navigate
          </a>
        </div>
      </div>
    </Card>
  );
}
