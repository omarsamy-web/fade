"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "./ui/button";

export function FavoriteButton({ businessId, initial, loggedIn, locale, labels }: { businessId: string; initial: boolean; loggedIn: boolean; locale: string; labels: { add: string; remove: string } }) {
  const [fav, setFav] = useState(initial);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      loading={busy}
      aria-pressed={fav}
      onClick={async () => {
        if (!loggedIn) return router.push(`/${locale}/login?next=${encodeURIComponent(location.pathname)}`);
        setBusy(true);
        try {
          await api("/api/favorites", fav ? "DELETE" : "POST", { businessId });
          setFav(!fav);
        } finally { setBusy(false); }
      }}
    >
      {fav ? "♥" : "♡"} {fav ? labels.remove : labels.add}
    </Button>
  );
}
