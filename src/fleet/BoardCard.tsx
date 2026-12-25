import { type TFunction } from "i18next";
import { Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import ErrorBoundary from "@/components/ErrorBoundary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useDurationLabel } from "@/hooks/use-duration";
import { useToast } from "@/hooks/use-toast";
import {
  type FirmwarePromotion,
  type FirmwareSlot,
  type FirmwareSlotsResponse,
  type SwitchPort,
  useAboutTabData,
  useFirmwareSlotsQuery,
  useHealthQuery,
  useNodesTabData,
  useSwitchPortsQuery,
} from "@/lib/api/get";
import { usePowerNodeMutation } from "@/lib/api/set";
import {
  EMPTY_VALUE,
  isReading,
  parseBoardDate,
  promotionOutcome,
  versionLabel,
} from "@/lib/format";

import { BoardScope, makeClient } from "./BoardScope";
import {
  boardLabel,
  type FleetBoard,
  type FleetConfig,
  outOfRange,
} from "./config";
import { FactoryPasswordCheck, FactoryPasswordNotice } from "./FactoryPassword";

interface Props {
  board: FleetBoard;
  range: FleetConfig["supportedBmcd"];
  /** Open this board's own interface. The card is a summary; everything you
   *  can actually change lives behind this. */
  onOpen?: () => void;
  /** Open the page that changes this board's password. */
  onChangePassword?: () => void;
}

/**
 * One board on the overview.
 *
 * Each board gets its OWN QueryClient. The hooks are shared with the board
 * interface and their query keys are global -- `["health"]`, not
 * `["health", board]` -- because on a board there is only ever one board.
 * Rendering them several times under one client would serve every card the
 * first board's answers. A client per card gives each its own cache without
 * touching nineteen hooks, and cache isolation is what we actually want:
 * these are different machines that happen to share a shape.
 */
export function BoardCard({ board, range, onOpen, onChangePassword }: Props) {
  // A board that was down and came back has to be re-asked, and the point of
  // the retry is a cache that does not remember the failure -- so a retry
  // means a NEW client, not an invalidation. The key remounts the boundary,
  // which is the only way to clear a React error boundary.
  const [attempt, setAttempt] = useState(0);
  const [client, setClient] = useState(() => makeClient(boardLabel(board)));

  const retry = () => {
    setClient(makeClient(boardLabel(board)));
    setAttempt((n) => n + 1);
  };

  return (
    <Card>
      <CardContent>
        <BoardScope board={board} client={client}>
          {/* Keyed like the boundary: a retry has a new client to ask. */}
          <FactoryPasswordCheck
            key={attempt}
            notice={
              <div className="flex flex-col gap-3">
                <Title board={board} sub={board.note} />
                <FactoryPasswordNotice onChangePassword={onChangePassword} />
              </div>
            }
          >
            <ErrorBoundary
              label={`board:${board.id}`}
              fallback={<Unreachable board={board} onRetry={retry} />}
            >
              <Suspense fallback={<Reaching board={board} />}>
                <BoardBody board={board} range={range} onOpen={onOpen} />
              </Suspense>
            </ErrorBoundary>
          </FactoryPasswordCheck>
        </BoardScope>
      </CardContent>
    </Card>
  );
}

function Title({ board, sub }: { board: FleetBoard; sub?: string }) {
  return (
    <div>
      <h2 className="text-base font-medium">{board.name ?? board.id}</h2>
      {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function Reaching({ board }: { board: FleetBoard }) {
  const { t } = useTranslation();
  return <Title board={board} sub={t("fleet.reaching")} />;
}

function Unreachable({
  board,
  onRetry,
}: {
  board: FleetBoard;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start justify-between gap-3">
      <Title board={board} sub={t("fleet.unreachable")} />
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="shrink-0"
        onClick={onRetry}
      >
        {t("fleet.tryAgain")}
      </Button>
    </div>
  );
}

function BoardBody({ board, range, onOpen }: Omit<Props, "onChangePassword">) {
  const {
    t,
    i18n: { language },
  } = useTranslation();
  const durationLabel = useDurationLabel();
  // Suspense queries: these three decide whether the card can render at all.
  const { data: about } = useAboutTabData();
  // node_info, not type=power. The board's own Nodes page derives power from
  // `power_on_time !== null` and nothing reads `type=power` at all.
  const { data: nodes } = useNodesTabData();
  // The rest are allowed to be missing -- an older daemon simply does not
  // serve them, and a card that refuses to draw because one panel is absent
  // would make the fleet less useful than the board it is summarising.
  const health = useHealthQuery();
  const ports = useSwitchPortsQuery();
  const slots = useFirmwareSlotsQuery();

  const bmcd = about.bmcd_version ?? null;
  const fault = outOfRange(bmcd, range);
  const promotion = promotionText(slots.data?.last_promotion, language, t);
  const uptimeSeconds = health.data?.uptime_seconds;
  const runningSlot = slots.data ? slotText(slots.data.running, t) : null;
  const rollbackSlot = slots.data ? slotText(slots.data.rollback, t) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Title board={board} sub={board.note ?? about.hostname} />
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            {t("about.firmwareVersion")}{" "}
            <b className="text-foreground">{versionLabel(about.version)}</b>
            {bmcd ? (
              <>
                {" · "}
                {t("about.daemonVersion")} {versionLabel(bmcd)}
              </>
            ) : null}
          </span>
          {onOpen ? (
            <Button size="sm" variant="outline" onClick={onOpen}>
              {t("fleet.open")}
            </Button>
          ) : null}
        </div>
      </div>

      {fault ? (
        <p className="rounded-md border border-warning/50 bg-warning/10 px-2 py-1 text-xs text-foreground">
          {t(fault.side === "older" ? "fleet.bmcdOlder" : "fleet.bmcdNewer", {
            version: fault.version,
            bound: fault.bound,
          })}{" "}
          {t("fleet.readingsIncomplete")}
        </p>
      ) : null}

      <div className="grid grid-cols-4 gap-2">
        {nodes.map((node, i) => {
          const poweredFor = node.power_on_time;
          const on = poweredFor != null;
          const since = poweredFor == null ? null : durationLabel(poweredFor);
          const port = ports.data?.find((p) => p.name === `node${i + 1}`);
          return (
            <div key={i} className="rounded-md border px-2 py-1 text-xs">
              <div className="font-medium">
                {t("nodes.node", { nodeId: i + 1 })}
              </div>
              <div className={on ? "text-foreground" : "text-muted-foreground"}>
                {on
                  ? since === null
                    ? t("nodes.powerOnUnreadable")
                    : t("nodes.powerOnFor", { duration: since })
                  : t("nodes.powerOff")}
              </div>
              <div className="text-muted-foreground">{portText(port, t)}</div>
              {/* The one control worth having on a summary. Everything else
                  wants the context of a full tab; "that node is wedged, cut
                  its power" does not, and making an operator open two views
                  to do it is how a fleet page stops being used. */}
              <Power board={board} nodeId={i + 1} on={on} />
            </div>
          );
        })}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
        <Fact
          label={t("info.healthUptime")}
          value={
            uptimeSeconds == null
              ? EMPTY_VALUE
              : (durationLabel(uptimeSeconds) ?? EMPTY_VALUE)
          }
        />
        <Fact
          label={t("info.healthClock")}
          value={clockText(health.data?.clock?.synchronised, t)}
        />
        <Fact
          label={t("firmwareUpgrade.slotRunning")}
          value={runningSlot?.value ?? EMPTY_VALUE}
          detail={runningSlot?.detail}
          muted={runningSlot?.muted}
        />
        <Fact
          label={t("firmwareUpgrade.slotRollback")}
          value={rollbackSlot?.value ?? EMPTY_VALUE}
          detail={rollbackSlot?.detail}
          muted={rollbackSlot?.muted}
        />
        <Fact
          label={t("firmwareUpgrade.slotNextboot")}
          value={stagedText(slots.data, t)}
        />
        <Fact
          label={t("firmwareUpgrade.slotPromotion")}
          value={promotion.value}
          title={promotion.title}
        />
      </dl>
    </div>
  );
}

function Fact({
  label,
  value,
  title,
  detail,
  muted = false,
}: {
  label: string;
  value: string;
  title?: string;
  /** Volume name under a slot whose version cannot be read. */
  detail?: string;
  /** An unreadable version is not a version, so it is not drawn as one. */
  muted?: boolean;
}) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex flex-col" title={title}>
        <span
          className={
            muted ? "font-medium text-muted-foreground" : "font-medium"
          }
        >
          {value}
        </span>
        {detail ? (
          <span className="font-normal text-muted-foreground">{detail}</span>
        ) : null}
      </dd>
    </div>
  );
}

/** Yes, no, or the daemon cannot say. Missing health is a dash, not a guess. */
function clockText(
  synchronised: boolean | null | undefined,
  t: TFunction
): string {
  if (synchronised === true) return t("info.healthClockSynced");
  if (synchronised === false) return t("info.healthClockNotSynced");
  if (synchronised === null) return t("info.healthClockUnknown");
  return EMPTY_VALUE;
}

/**
 * What a node's switch port is doing, in the words the node tiles use.
 *
 * No port in the answer is a dash: the line stays, and it does not claim the
 * port is down. A port the driver never registered is the absent wording.
 */
function portText(port: SwitchPort | undefined, t: TFunction): string {
  if (!port) return EMPTY_VALUE;
  if (!port.present) return t("nodes.linkAbsent");
  if (port.link) {
    return isReading(port.speed_mbps)
      ? `${t("nodes.linkUp")} · ${t("nodes.linkSpeed", { speed: port.speed_mbps })}`
      : t("nodes.linkUp");
  }
  return t("nodes.linkDown");
}

/**
 * A slot, named the way the firmware page names it.
 *
 * The daemon reports a slot as an object. An older daemon answers with a bare
 * string. Both are handled, because the fleet talks to boards on different
 * firmware by design and neither shape is wrong. A version is labelled with
 * `versionLabel`, so it carries one "v" here and on the board.
 *
 * No version is the usual answer on the rollback slot: that volume is not
 * mounted, so nothing can read it. The firmware page says the version is
 * unreadable and keeps the volume name under that sentence. The volume is
 * not the version, and printing it in the version's place would say it was.
 */
function slotText(
  slot: FirmwareSlot | string | null | undefined,
  t: TFunction
): { value: string; detail?: string; muted?: boolean } {
  if (slot == null) return { value: t("firmwareUpgrade.slotMissing") };
  if (typeof slot === "string") return { value: slot || EMPTY_VALUE };
  if (slot.version) return { value: versionLabel(slot.version) };
  return {
    value: t("firmwareUpgrade.slotVersionUnreadable"),
    detail: slot.volume || undefined,
    muted: true,
  };
}

/** What the next boot will do. Three-valued, as on the firmware page: a
 *  failed read is not "nothing staged". */
function stagedText(
  slots: FirmwareSlotsResponse | undefined,
  t: TFunction
): string {
  if (!slots) return EMPTY_VALUE;
  if (slots.update_staged === true) return stagedNote(slots.staged, t);
  if (slots.update_staged === false) {
    return t("firmwareUpgrade.slotNothingStaged");
  }
  return t("firmwareUpgrade.slotStagedUnknown");
}

function stagedNote(
  staged:
    | string
    | { version?: string | null; file?: string | null }
    | null
    | undefined,
  t: TFunction
): string {
  if (typeof staged === "string") {
    return staged || t("firmwareUpgrade.slotStagedUnnamed");
  }
  return (
    staged?.version ?? staged?.file ?? t("firmwareUpgrade.slotStagedUnnamed")
  );
}

/**
 * The gate's last decision, dated the way the firmware page dates it.
 *
 * `parseBoardDate` reads the board's own `date` stamp. `new Date` on that
 * string prints "Invalid Date" on engines that do not accept the shape, so
 * a stamp it cannot read stays as the board wrote it.
 */
function promotionText(
  promotion: FirmwarePromotion | string | null | undefined,
  language: string,
  t: TFunction
): { value: string; title?: string } {
  if (promotion == null) return { value: EMPTY_VALUE };
  if (typeof promotion === "string") {
    return { value: promotion || EMPTY_VALUE };
  }
  const date = promotion.timestamp ? parseBoardDate(promotion.timestamp) : null;
  const when = date
    ? date.toLocaleString(language, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : promotion.timestamp || null;
  const outcome = promotionOutcome(promotion.message);
  const verdict =
    outcome === "passed"
      ? t("firmwareUpgrade.promotionPassed")
      : outcome === "rolledBack"
        ? t("firmwareUpgrade.promotionRolledBack")
        : t("firmwareUpgrade.promotionUnknown");
  const value = [verdict, when].filter(Boolean).join(" · ");
  return { value: value || EMPTY_VALUE, title: promotion.message || undefined };
}

/**
 * Power one node, from the overview.
 *
 * No confirmation here, unlike the board's own Nodes page, and that is a
 * decision rather than an oversight: the switch is small, it is beside a
 * label saying which node on which board, and an operator who opened a fleet
 * page to cut power to a wedged module should not have to answer a dialogue
 * about it. The Nodes tab, where a mis-click is easier, keeps its
 * confirmation.
 *
 * The toast names the board. A fleet's toasts that say only "Node 3" are
 * worse than none. The prefix is the toast scope; the sentence is the one
 * the Nodes page already uses.
 */
function Power({
  board,
  nodeId,
  on,
}: {
  board: FleetBoard;
  nodeId: number;
  on: boolean;
}) {
  const { t } = useTranslation();
  const power = usePowerNodeMutation();
  const { toast } = useToast();
  const who = board.name ?? board.id;

  return (
    <div className="mt-1 flex items-center gap-1">
      <Switch
        checked={on}
        disabled={power.isPending}
        aria-label={t("fleet.ariaPowerNode", { nodeId, board: who })}
        onCheckedChange={(next) => {
          power.mutate(
            { nodeId, powerOn: next },
            {
              onSuccess: () => {
                toast({
                  title: t(next ? "nodes.nodeOn" : "nodes.nodeOff", {
                    nodeId,
                  }),
                });
              },
            }
          );
        }}
      />
    </div>
  );
}
