// Filters shared by the CRM and analytics pages. Everything comes from the URL (?lang=hi-IN&minWill=50…),
// so a filtered view can be bookmarked or shared with a colleague.

import { CARDS } from "./knowledge.ts";
import type { Application, Callback, Customer } from "./store.ts";

export type CustomerFilter = { q?: string; lang?: string; card?: string; minWill?: string; minSent?: string; since?: string; has?: string };

export const FILTER_KEYS = ["q", "lang", "card", "minWill", "minSent", "since", "has"] as const;

export function readFilter(sp: Record<string, string | undefined>): CustomerFilter {
  const f: CustomerFilter = {};
  for (const k of FILTER_KEYS) if (sp[k]) f[k] = String(sp[k]).slice(0, 60);
  return f;
}

export function isFiltered(f: CustomerFilter) {
  return FILTER_KEYS.some((k) => f[k]);
}

/** Query string for a link that keeps the current filters (and optionally sets a funnel step). */
export function qs(f: CustomerFilter, extra: Record<string, string | undefined> = {}) {
  const p = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) p.set(k, f[k]!);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function applyFilter(all: Customer[], f: CustomerFilter, ctx: { apps: Application[]; cbs: Callback[] }, now = Date.now()) {
  const q = f.q?.toLowerCase().trim();
  const minWill = f.minWill ? Number(f.minWill) : undefined;
  const minSent = f.minSent ? Number(f.minSent) : undefined;
  const days = f.since && f.since !== "all" ? Number(f.since) : undefined;
  return all.filter((c) => {
    if (q && !`${c.name ?? ""} ${c.mobile ?? ""} ${c.city ?? ""} ${c.id}`.toLowerCase().includes(q)) return false;
    if (f.lang && c.language !== f.lang) return false;
    if (f.card) {
      const card = CARDS.find((x) => x.id === f.card);
      const wants = c.profile.interested_card ?? "";
      const applied = ctx.apps.some((a) => a.customerId === c.id && a.card === card?.name);
      if (!card || (!wants.includes(card.name.replace("Aakash ", "").replace(" Card", "")) && !applied)) return false;
    }
    if (minWill !== undefined && !((c.avgWillingness ?? -1) >= minWill)) return false;
    if (minSent !== undefined && !((c.avgSentiment ?? -1) >= minSent)) return false;
    if (days && now - Date.parse(c.updatedAt) > days * 86400000) return false;
    if (f.has === "callback" && !ctx.cbs.some((b) => b.customerId === c.id && (b.status === "scheduled" || b.status === "reminder_sent" || b.status === "dialing"))) return false;
    if (f.has === "application" && !ctx.apps.some((a) => a.customerId === c.id)) return false;
    if (f.has === "mobile" && !c.mobile) return false;
    return true;
  });
}
