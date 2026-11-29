"use client";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export function LogoutButton({ label, locale }: { label: string; locale: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await api("/api/auth/logout", "POST");
        router.push(`/${locale}`);
        router.refresh();
      }}
      className="opacity-80 hover:opacity-100"
    >
      {label}
    </button>
  );
}
