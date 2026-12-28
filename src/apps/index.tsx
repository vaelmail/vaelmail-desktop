import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { AppId } from "@/lib/desktop/registry";

type Loader = () => Promise<{ default: ComponentType }>;

const loaders: Record<AppId, Loader> = {
  mail: () => import("./mail"),
  compose: () => import("./compose"),
  contacts: () => import("./contacts"),
  aliases: () => import("./aliases"),
  settings: () => import("./settings"),
  about: () => import("./about"),
};

export const appComponents = Object.fromEntries(
  Object.entries(loaders).map(([id, loader]) => [id, lazy(loader)]),
) as Record<AppId, LazyExoticComponent<ComponentType>>;

export function warmApps(): void {
  const next = [loaders.compose, loaders.settings, loaders.aliases, loaders.contacts];
  const step = () => {
    const loader = next.shift();
    if (loader) void loader().then(() => window.setTimeout(step, 120));
  };
  window.setTimeout(step, 1500);
}
