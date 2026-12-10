import { Frequence, Subscription } from "../types/subscription";

export interface SubscriptionTotals {
  mensuel: number;
  annuel: number;
  actifsCount: number;
}

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatLocalDateIso(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseIsoDateParts(isoDate: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = ISO_DATE_REGEX.exec(isoDate.trim());
  if (!match) {
    throw new Error(`Date ISO invalide : "${isoDate}" (attendu YYYY-MM-DD)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Date calendaire inexistante : "${isoDate}"`);
  }

  return { year, month, day };
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function addPeriodToDate(isoDate: string, frequence: Frequence): string {
  const { year, month, day } = parseIsoDateParts(isoDate);

  if (frequence === "hebdomadaire") {
    const utcDate = new Date(Date.UTC(year, month - 1, day + 7));
    return `${utcDate.getUTCFullYear()}-${pad2(utcDate.getUTCMonth() + 1)}-${pad2(
      utcDate.getUTCDate()
    )}`;
  }

  if (frequence === "mensuel") {
    const totalMonths = year * 12 + (month - 1) + 1;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    const clampedDay = Math.min(day, getDaysInMonth(nextYear, nextMonth));
    return `${nextYear}-${pad2(nextMonth)}-${pad2(clampedDay)}`;
  }

  const nextYear = year + 1;
  const clampedDay = Math.min(day, getDaysInMonth(nextYear, month));
  return `${nextYear}-${pad2(month)}-${pad2(clampedDay)}`;
}

export function getAnnualAmount(montant: number, frequence: Frequence): number {
  const safeAmount = Number.isFinite(montant) && montant > 0 ? montant : 0;
  if (frequence === "annuel") return roundMoney(safeAmount);
  if (frequence === "hebdomadaire") return roundMoney(safeAmount * 52);
  return roundMoney(safeAmount * 12);
}

export function getMonthlyAmount(montant: number, frequence: Frequence): number {
  return roundMoney(getAnnualAmount(montant, frequence) / 12);
}

export function calculateTotals(subscriptions: Subscription[]): SubscriptionTotals {
  let annualSum = 0;
  let actifsCount = 0;

  for (const sub of subscriptions) {
    if (!sub.actif) continue;
    actifsCount += 1;
    annualSum += getAnnualAmount(sub.montant, sub.frequence);
  }

  const annuel = roundMoney(annualSum);
  const mensuel = roundMoney(annuel / 12);

  return { mensuel, annuel, actifsCount };
}

export function syncSubscriptionDueDate(
  subscription: Subscription,
  todayIso: string = formatLocalDateIso()
): { subscription: Subscription; changed: boolean } {
  parseIsoDateParts(todayIso);
  let currentDate = subscription.prochaine_date;
  let estEssai = subscription.est_essai_gratuit;
  let changed = false;

  while (currentDate < todayIso) {
    currentDate = addPeriodToDate(currentDate, subscription.frequence);
    if (estEssai) {
      estEssai = false;
    }
    changed = true;
  }

  if (!changed) {
    return { subscription, changed: false };
  }

  return {
    subscription: {
      ...subscription,
      prochaine_date: currentDate,
      est_essai_gratuit: estEssai,
    },
    changed: true,
  };
}

export function syncAllSubscriptions(
  subscriptions: Subscription[],
  todayIso: string = formatLocalDateIso()
): { subscriptions: Subscription[]; hasChanges: boolean } {
  let hasChanges = false;
  const nextSubscriptions = subscriptions.map((sub) => {
    const res = syncSubscriptionDueDate(sub, todayIso);
    if (res.changed) {
      hasChanges = true;
      return res.subscription;
    }
    return sub;
  });

  return { subscriptions: nextSubscriptions, hasChanges };
}

export function sortSubscriptionsByDueDate(subscriptions: Subscription[]): Subscription[] {
  return [...subscriptions].sort((a, b) => {
    if (a.actif !== b.actif) {
      return a.actif ? -1 : 1;
    }
    if (a.prochaine_date !== b.prochaine_date) {
      return a.prochaine_date.localeCompare(b.prochaine_date);
    }
    return a.nom.localeCompare(b.nom);
  });
}

export function daysUntilDate(
  targetIsoDate: string,
  todayIso: string = formatLocalDateIso()
): number {
  const target = parseIsoDateParts(targetIsoDate);
  const today = parseIsoDateParts(todayIso);

  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);

  return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function getUpcomingSubscriptions(
  subscriptions: Subscription[],
  withinDays: number = 14,
  todayIso: string = formatLocalDateIso()
): Subscription[] {
  return sortSubscriptionsByDueDate(
    subscriptions.filter((sub) => {
      if (!sub.actif) return false;
      const diff = daysUntilDate(sub.prochaine_date, todayIso);
      return diff >= 0 && diff <= withinDays;
    })
  );
}

export function getActiveTrials(subscriptions: Subscription[]): Subscription[] {
  return sortSubscriptionsByDueDate(
    subscriptions.filter((sub) => sub.actif && sub.est_essai_gratuit)
  );
}

export function getUpcomingTotal(
  subscriptions: Subscription[],
  withinDays: number = 14,
  todayIso: string = formatLocalDateIso()
): number {
  const upcoming = getUpcomingSubscriptions(subscriptions, withinDays, todayIso);
  const sum = upcoming.reduce((acc, sub) => acc + sub.montant, 0);
  return roundMoney(sum);
}

export function advanceSubscriptionOnce(subscription: Subscription): Subscription {
  return {
    ...subscription,
    prochaine_date: addPeriodToDate(subscription.prochaine_date, subscription.frequence),
    est_essai_gratuit: false,
  };
}

import { Categorie } from "../types/subscription";

export interface CategorySummaryItem {
  categorie: Categorie;
  mensuel: number;
  annuel: number;
  count: number;
}

export const CATEGORIES: Categorie[] = ["Streaming", "Cloud", "Sport", "Autre"];

export function normalizeCategory(value: unknown): Categorie {
  if (
    value === "Streaming" ||
    value === "Cloud" ||
    value === "Sport" ||
    value === "Autre"
  ) {
    return value;
  }
  return "Autre";
}

export function calculateCategoryBreakdown(
  subscriptions: Subscription[]
): CategorySummaryItem[] {
  const map: Record<Categorie, { annual: number; count: number }> = {
    Streaming: { annual: 0, count: 0 },
    Cloud: { annual: 0, count: 0 },
    Sport: { annual: 0, count: 0 },
    Autre: { annual: 0, count: 0 },
  };

  for (const sub of subscriptions) {
    if (!sub.actif) continue;
    const cat = normalizeCategory(sub.categorie);
    map[cat].annual += getAnnualAmount(sub.montant, sub.frequence);
    map[cat].count += 1;
  }

  return CATEGORIES.map((categorie) => {
    const annuel = roundMoney(map[categorie].annual);
    const mensuel = roundMoney(annuel / 12);
    return {
      categorie,
      mensuel,
      annuel,
      count: map[categorie].count,
    };
  });
}

export type SortMode = "dueDate" | "monthlyDesc";

export function sortSubscriptions(
  subscriptions: Subscription[],
  sortMode: SortMode = "dueDate"
): Subscription[] {
  if (sortMode === "dueDate") {
    return sortSubscriptionsByDueDate(subscriptions);
  }

  return [...subscriptions].sort((a, b) => {
    if (a.actif !== b.actif) {
      return a.actif ? -1 : 1;
    }
    const monthlyA = getMonthlyAmount(a.montant, a.frequence);
    const monthlyB = getMonthlyAmount(b.montant, b.frequence);
    if (monthlyA !== monthlyB) {
      return monthlyB - monthlyA;
    }
    if (a.prochaine_date !== b.prochaine_date) {
      return a.prochaine_date.localeCompare(b.prochaine_date);
    }
    return a.nom.localeCompare(b.nom);
  });
}
