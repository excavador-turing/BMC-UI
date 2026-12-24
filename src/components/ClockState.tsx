import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";

/**
 * Whether the clock is synchronised: yes, no, or the daemon cannot say.
 *
 * True and false are chrony's answer. Null (and a field the daemon left out)
 * means chrony could not be reached, which is a different fact and must not
 * be drawn as "not synchronised" -- one says the clock is wrong, the other
 * says nobody knows.
 *
 * The Time card and the health row both answer this. They used to each keep
 * their own copy of the three-way choice, so the two could drift. The chrome
 * stays different: a header takes a badge, a table cell takes an icon and the
 * words already translated for that row.
 */
export default function ClockState({
  synchronised,
  variant,
}: {
  synchronised: boolean | null | undefined;
  variant: "badge" | "inline";
}) {
  const { t } = useTranslation();

  if (variant === "badge") {
    if (synchronised === true) {
      return <Badge variant="success">{t("settings.timeBadgeSynced")}</Badge>;
    }
    if (synchronised === false) {
      return (
        <Badge variant="warning">{t("settings.timeBadgeNotSynced")}</Badge>
      );
    }
    return (
      <Badge variant="outline" title={t("settings.timeUnknown")}>
        {t("settings.timeBadgeUnknown")}
      </Badge>
    );
  }

  if (synchronised === true) {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium">
        <CircleCheckIcon className="size-4" />
        {t("info.healthClockSynced")}
      </span>
    );
  }
  if (synchronised === false) {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-warning">
        <TriangleAlertIcon className="size-4" />
        {t("info.healthClockNotSynced")}
      </span>
    );
  }
  return (
    <span className="text-muted-foreground">
      {t("info.healthClockUnknown")}
    </span>
  );
}
