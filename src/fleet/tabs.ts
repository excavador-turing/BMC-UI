import { type ComponentType, lazy, type LazyExoticComponent } from "react";

import { navigation, type NavItem } from "@/lib/navigation";

/**
 * The board application's tabs, as the fleet renders them.
 *
 * Every one of these is the SAME component the board interface uses, imported
 * from its route file rather than reimplemented. That is the point of the
 * exercise: a control that exists once behaves identically in both places and
 * cannot drift into a worse copy.
 *
 * The lazy wrappers are built HERE, at module scope, and not inside a render.
 * `lazy()` returns a new component type each time it is called, and a new type
 * means React unmounts and remounts the subtree -- so building them per render
 * would reset every tab's state on every keystroke. Cheap to get wrong and
 * invisible until someone types into a form.
 *
 * Loaded lazily for the same reason the board's own routes are: a fleet
 * showing eight cards has no business parsing the firmware upgrade page.
 *
 * Order and labels come from `navigation`, the list the sidebar already
 * draws. This file only knows how to load a page. A second list of titles
 * would drift, which is how the fleet once said "Flash a module" where the
 * board says "Flash Node", and listed Security before Firmware.
 */
export interface FleetTab {
  /** Path segment in the hash. The page's path without the leading slash. */
  id: string;
  /** A `navigation.*` translation key, the same one the sidebar uses. */
  label: string;
  /** Takes `?node=`; the two that do get it passed through. */
  takesNode?: boolean;
  Component: LazyExoticComponent<ComponentType<{ preselected?: number }>>;
}

type Preselectable = ComponentType<{ preselected?: number }>;

/** `lazy()` over a named export rather than a default one, since the board's
 *  route files export their component by name beside the route itself. */
function named(
  load: () => Promise<Record<string, unknown>>,
  name: string
): LazyExoticComponent<Preselectable> {
  return lazy(async () => {
    const module = await load();
    return { default: module[name] as Preselectable };
  });
}

interface TabPage {
  takesNode?: boolean;
  Component: LazyExoticComponent<Preselectable>;
}

/**
 * How to load each board page. Keyed by the path `navigation` already uses,
 * so a page shows up here only when the sidebar lists it and this map can
 * mount it. Docs and GitHub are in the sidebar and absent here: they are
 * other sites, not tabs.
 */
const PAGE_BY_URL: Record<string, TabPage> = {
  "/info": {
    Component: named(() => import("@/routes/_tabLayout/info.lazy"), "Info"),
  },
  "/power-control": {
    Component: named(
      () => import("@/routes/_tabLayout/power-control.lazy"),
      "NodesTab"
    ),
  },
  "/console": {
    takesNode: true,
    Component: named(
      () => import("@/routes/_tabLayout/console.lazy"),
      "SerialConsoleTab"
    ),
  },
  "/flash-node": {
    takesNode: true,
    Component: named(
      () => import("@/routes/_tabLayout/flash-node.lazy"),
      "FlashNode"
    ),
  },
  "/usb": {
    Component: named(() => import("@/routes/_tabLayout/usb.lazy"), "USB"),
  },
  "/network": {
    Component: named(
      () => import("@/routes/_tabLayout/network.lazy"),
      "Network"
    ),
  },
  "/switch": {
    Component: named(() => import("@/routes/_tabLayout/switch.lazy"), "Switch"),
  },
  "/cooling": {
    Component: named(
      () => import("@/routes/_tabLayout/cooling.lazy"),
      "Cooling"
    ),
  },
  "/firmware-upgrade": {
    Component: named(
      () => import("@/routes/_tabLayout/firmware-upgrade.lazy"),
      "FirmwareUpgrade"
    ),
  },
  "/settings": {
    Component: named(
      () => import("@/routes/_tabLayout/settings.lazy"),
      "Settings"
    ),
  },
  "/security": {
    Component: named(
      () => import("@/routes/_tabLayout/security.lazy"),
      "Security"
    ),
  },
};

function pagesOf(item: NavItem): { title: string; url: string }[] {
  if (item.external) return [];
  return [
    ...(item.url ? [{ title: item.title, url: item.url }] : []),
    ...(item.items ?? []),
  ];
}

export const FLEET_TABS: FleetTab[] = navigation.flatMap((section) =>
  section.items.flatMap((item) =>
    pagesOf(item).flatMap((page) => {
      const found = PAGE_BY_URL[page.url];
      if (!found) return [];
      return [
        {
          id: page.url.replace(/^\//, ""),
          label: page.title,
          takesNode: found.takesNode,
          Component: found.Component,
        },
      ];
    })
  )
);

export const DEFAULT_TAB = FLEET_TABS[0].id;

export function findTab(id: string): FleetTab {
  return FLEET_TABS.find((tab) => tab.id === id) ?? FLEET_TABS[0];
}
