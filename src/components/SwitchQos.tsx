import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { useAxiosWithAuth } from "@/lib/api/_core";
import { type QosPort, useQos } from "@/lib/api/metrics";
import { cn } from "@/lib/utils";
interface Row {
  name: string;
  ingress: string;
  egress: string;
  priority: number;
}
function display(p: QosPort): Row {
  return {
    ...p,
    ingress: p.ingress ? String(p.ingress / 1000) : "",
    egress: p.egress ? String(p.egress / 1000) : "",
  };
}
const name = (p: string) =>
  p.startsWith("node") ? "Node " + p.slice(4) : p.toUpperCase();
const field =
  "h-9 w-full rounded-md border border-neutral-300 bg-white px-2 text-sm dark:border-neutral-700 dark:bg-neutral-900";
const valid = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 1000;
};
// The API uses integer kbit/s. Reserve zero for an empty or unlimited rate.
function toKbit(value: string) {
  const rate = Number(value);
  return rate > 0 ? Math.max(1, Math.round(rate * 1000)) : 0;
}
export function SwitchQos() {
  const { t } = useTranslation();
  const query = useQos(true);
  const api = useAxiosWithAuth();
  const [draft, setDraft] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const data = query.data;
  const rows = (data?.pending ? null : draft) ?? data?.ports.map(display) ?? [];
  const invalid = rows.some((r) => !valid(r.ingress) || !valid(r.egress));
  function edit(
    i: number,
    key: "ingress" | "egress" | "priority",
    raw: string
  ) {
    setDraft(
      rows.map((r, j) =>
        i === j ? { ...r, [key]: key === "priority" ? Number(raw) : raw } : r
      )
    );
  }
  async function send(action: "test" | "confirm" | "revert") {
    setBusy(true);
    setError(false);
    try {
      await api.post(
        "/bmc/network/switch/qos",
        action === "test"
          ? {
              action,
              ports: rows.map((r) => ({
                ...r,
                ingress: toKbit(r.ingress),
                egress: toKbit(r.egress),
              })),
            }
          : { action, id: data?.id }
      );
      setDraft(null);
      await query.refetch();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (query.isError)
    return (
      <p role="alert" className="text-sm text-red-700">
        {t("metrics.qosUnavailable")}
      </p>
    );
  if (!data) return <p role="status">{t("metrics.loading")}</p>;
  return (
    <div className="flex flex-col gap-4">
      {!data.supported && (
        <p
          role="alert"
          className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
        >
          {t("metrics.qosUnsupported")}
        </p>
      )}
      {data.pending && (
        <div className="rounded-lg border border-amber-300 p-3 text-sm">
          {t("metrics.qosPending", { seconds: data.seconds })}
          <div className="mt-2 flex gap-2">
            <Button disabled={busy} onClick={() => void send("revert")}>
              {t("switchConfig.revertNow")}
            </Button>
            <Button disabled={busy} onClick={() => void send("confirm")}>
              {t("switchConfig.confirm")}
            </Button>
          </div>
        </div>
      )}
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-700",
          !data.supported && "opacity-60"
        )}
      >
        <div className="hidden gap-3 bg-neutral-50 px-4 py-3 text-xs font-semibold md:grid md:grid-cols-[1fr_1fr_1fr_0.7fr] dark:bg-neutral-800">
          <span>{t("metrics.port")}</span>
          <span>{t("metrics.ingressLimit")}</span>
          <span>{t("metrics.egressLimit")}</span>
          <span>{t("metrics.priority")}</span>
        </div>
        {rows.map((r, i) => (
          <div
            key={r.name}
            className="grid grid-cols-3 items-end gap-3 border-t border-neutral-200 px-4 py-3 md:grid-cols-[1fr_1fr_1fr_0.7fr] md:items-center dark:border-neutral-700"
          >
            <span className="col-span-3 font-semibold md:col-span-1">
              {name(r.name)}
            </span>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs break-words md:hidden">
                {t("metrics.ingressLimit")}
              </span>
              <input
                aria-label={name(r.name) + " " + t("metrics.ingressLimit")}
                aria-invalid={!valid(r.ingress)}
                className={cn(
                  field,
                  !valid(r.ingress) && "border-red-500 ring-1 ring-red-500"
                )}
                disabled={!data.supported || busy || data.pending}
                min="0"
                max="1000"
                step="any"
                type="number"
                value={r.ingress}
                onChange={(e) => edit(i, "ingress", e.target.value)}
                placeholder={t("metrics.unlimited")}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs break-words md:hidden">
                {t("metrics.egressLimit")}
              </span>
              <input
                aria-label={name(r.name) + " " + t("metrics.egressLimit")}
                aria-invalid={!valid(r.egress)}
                className={cn(
                  field,
                  !valid(r.egress) && "border-red-500 ring-1 ring-red-500"
                )}
                disabled={!data.supported || busy || data.pending}
                min="0"
                max="1000"
                step="any"
                type="number"
                value={r.egress}
                onChange={(e) => edit(i, "egress", e.target.value)}
                placeholder={t("metrics.unlimited")}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-xs break-words md:hidden">
                {t("metrics.priority")}
              </span>
              <select
                aria-label={name(r.name) + " " + t("metrics.priority")}
                className={field}
                disabled={!data.supported || busy || data.pending}
                value={r.priority}
                onChange={(e) => edit(i, "priority", e.target.value)}
              >
                {Array.from({ length: 8 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {t("metrics.qosUnavailable")}
        </p>
      )}
      {data.supported && !data.pending && (
        <Button
          disabled={busy || !draft || invalid}
          onClick={() => void send("test")}
        >
          {t("switchConfig.apply")}
        </Button>
      )}
      <p className="text-xs text-neutral-500">{t("metrics.qosHint")}</p>
    </div>
  );
}
