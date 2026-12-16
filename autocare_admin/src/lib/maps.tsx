import { MapPin } from "lucide-react";
import { Row, text } from "./backend";
export function MapPanel({ rows }: { rows: Row[] }) {
  const base = import.meta.env.VITE_MAP_EMBED_URL;
  return (
    <section className="map-panel">
      {base ? (
        <iframe
          title="Configured operations map"
          src={base}
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="map-unconfigured">
          <MapPin size={45} />
          <h3>Emergency operations map</h3>
          <p>
            Map display is not configured. Select a request in the queue to
            manage its assignment. Recorded coordinates are listed below when
            available.
          </p>
          {rows
            .filter((r) => r.latitude != null && r.longitude != null)
            .map((r) => (
              <p key={text(r.id)}>
                {text(r.type)} · Recorded coordinates: {text(r.latitude)},{" "}
                {text(r.longitude)}
              </p>
            ))}
        </div>
      )}
    </section>
  );
}
