import { Card } from "./card";

/** KPI tile: small label, large value, optional secondary line (e.g. booking count). */
export function StatCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
      {detail && <p className="mt-0.5 text-sm text-muted">{detail}</p>}
    </Card>
  );
}
