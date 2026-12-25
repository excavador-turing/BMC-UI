import { Suspense } from "react";
import { useTranslation } from "react-i18next";

import ErrorBoundary from "@/components/ErrorBoundary";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type FleetBoard } from "@/fleet/config";
import {
  FactoryPasswordCheck,
  FactoryPasswordNotice,
} from "@/fleet/FactoryPassword";
import { type FleetRoute } from "@/fleet/route";
import { DEFAULT_TAB, findTab, FLEET_TABS } from "@/fleet/tabs";

/**
 * One board, with every tab the board's own interface has.
 *
 * The tabs are the SAME components, imported from the board application's
 * route files rather than reimplemented. A control that exists once behaves
 * the same in both places and cannot drift into a worse copy; the cost is that
 * those components had to stop assuming a router above them, which is what
 * `NodeNavContext` and the `preselected` props are for.
 */
export function BoardTabs({
  board,
  route,
  go,
}: {
  board: FleetBoard;
  route: FleetRoute;
  go: (next: FleetRoute) => void;
}) {
  const { t } = useTranslation();
  const active = route.tab || DEFAULT_TAB;
  const tab = findTab(active);

  return (
    <div>
      {/* One row that scrolls rather than one that wraps: ten tabs wrapped to
          four lines at 390px. A wrapped row also moves every tab sideways
          when one is added, which is how somebody ends up on Settings having
          aimed at Network. */}
      <Tabs
        value={active}
        onValueChange={(next: string) => {
          go({ board: board.id, tab: next });
        }}
        className="mb-4 overflow-x-auto border-b pb-2"
      >
        <TabsList variant="line">
          {FLEET_TABS.map((entry) => (
            <TabsTrigger key={entry.id} value={entry.id}>
              {t(entry.label)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* On a factory board only Security works: it holds the password form. */}
      <FactoryPasswordCheck
        keepChildren={tab.id === "security"}
        notice={
          <div className="mb-4">
            <FactoryPasswordNotice
              onChangePassword={
                tab.id === "security"
                  ? undefined
                  : () => {
                      go({ board: board.id, tab: "security" });
                    }
              }
            />
          </div>
        }
      >
        {/* Per tab, not per board: a tab that throws should cost that tab, and
            the board's other tabs stay reachable from the bar above. */}
        <ErrorBoundary
          key={`${board.id}:${active}`}
          label={`fleet:${board.id}:${active}`}
          fallback={
            <p className="text-sm text-destructive">
              {t("fleet.tabFailed", { name: board.name ?? board.id })}
            </p>
          }
        >
          <Suspense
            fallback={
              <p className="text-sm text-muted-foreground">
                {t("fleet.reachingNamed", { name: board.name ?? board.id })}
              </p>
            }
          >
            <tab.Component
              preselected={tab.takesNode ? route.node : undefined}
            />
          </Suspense>
        </ErrorBoundary>
      </FactoryPasswordCheck>
    </div>
  );
}
