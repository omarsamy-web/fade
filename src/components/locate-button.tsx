"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "./ui/button";

/** Asks for browser geolocation and re-runs the search sorted by distance. Coordinates stay in the URL only. */
export function LocateButton({ label, errorLabel }: { label: string; errorLabel: string }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [err, setErr] = useState(false);
  return (
    <div>
      <Button type="button" variant="secondary" size="sm" onClick={() => {
        setErr(false);
        navigator.geolocation?.getCurrentPosition(
          (pos) => {
            const q = new URLSearchParams(sp.toString());
            q.set("lat", pos.coords.latitude.toFixed(4));
            q.set("lng", pos.coords.longitude.toFixed(4));
            q.set("sort", "distance");
            q.delete("page");
            router.push(`${path}?${q.toString()}`);
          },
          () => setErr(true),
          { timeout: 8000 },
        );
        if (!navigator.geolocation) setErr(true);
      }}>
        📍 {label}
      </Button>
      {err && <p role="alert" className="mt-1 text-sm text-danger">{errorLabel}</p>}
    </div>
  );
}
