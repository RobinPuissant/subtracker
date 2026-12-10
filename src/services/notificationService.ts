import * as Notifications from "expo-notifications";
import { Subscription } from "../types/subscription";
import { parseIsoDateParts } from "./subscriptionMath";

export interface NotificationConfig {
  reminderTime: string; // "HH:MM"
  currencySymbol: string;
}

export interface ScheduledReminderPayload {
  title: string;
  body: string;
  triggerDate: Date;
  subscriptionId: string;
}

export interface LocalNotificationAdapter {
  requestPermissionsIfNeeded(): Promise<boolean>;
  schedule(payload: ScheduledReminderPayload): Promise<string>;
  cancel(notificationId: string): Promise<void>;
}

export function configureForegroundNotificationBehavior(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export const expoNotificationAdapter: LocalNotificationAdapter = {
  async requestPermissionsIfNeeded(): Promise<boolean> {
    const current = await Notifications.getPermissionsAsync();
    if (
      current.granted ||
      current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
    ) {
      return true;
    }
    const requested = await Notifications.requestPermissionsAsync();
    return Boolean(
      requested.granted ||
        requested.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
    );
  },

  async schedule(payload: ScheduledReminderPayload): Promise<string> {
    return Notifications.scheduleNotificationAsync({
      content: {
        title: payload.title,
        body: payload.body,
        data: { subscriptionId: payload.subscriptionId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: payload.triggerDate,
      },
    });
  },

  async cancel(notificationId: string): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  },
};

function parseReminderTime(reminderTime: string): { hours: number; minutes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(reminderTime.trim());
  if (!match) {
    return { hours: 9, minutes: 0 };
  }
  return {
    hours: Number(match[1]),
    minutes: Number(match[2]),
  };
}

export function computeReminderDate(
  prochaineDateIso: string,
  joursRappel: number,
  reminderTime: string
): Date {
  const { year, month, day } = parseIsoDateParts(prochaineDateIso);
  const safeDays = Math.max(0, Math.floor(joursRappel));
  const { hours, minutes } = parseReminderTime(reminderTime);

  return new Date(year, month - 1, day - safeDays, hours, minutes, 0, 0);
}

function formatLeadTimePhrase(joursRappel: number): string {
  const safeDays = Math.max(0, Math.floor(joursRappel));
  if (safeDays === 0) return "aujourd'hui";
  if (safeDays === 1) return "demain";
  return `dans ${safeDays} jours`;
}

function formatFormattedAmount(montant: number, currencySymbol: string): string {
  const formattedNumber = montant.toFixed(2).replace(".", ",");
  return `${formattedNumber} ${currencySymbol}`;
}

export function buildReminderMessage(
  subscription: Subscription,
  currencySymbol: string
): { title: string; body: string } {
  const timing = formatLeadTimePhrase(subscription.jours_rappel);
  const amountText = formatFormattedAmount(subscription.montant, currencySymbol);

  if (subscription.est_essai_gratuit) {
    return {
      title: `Fin d'essai : ${subscription.nom}`,
      body: `Votre essai gratuit se termine ${timing} (puis ${amountText} / ${subscription.frequence}).`,
    };
  }

  return {
    title: `Échéance : ${subscription.nom}`,
    body: `Prélèvement de ${amountText} prévu ${timing} (${subscription.prochaine_date}).`,
  };
}

export class SubscriptionNotificationManager {
  constructor(
    private readonly adapter: LocalNotificationAdapter,
    private readonly config: NotificationConfig
  ) {}

  async cancelSubscriptionReminder(subscription: Subscription): Promise<Subscription> {
    if (subscription.notification_id) {
      await this.adapter.cancel(subscription.notification_id);
      return { ...subscription, notification_id: null };
    }
    return subscription;
  }

  async scheduleSubscriptionReminder(
    subscription: Subscription,
    now: Date = new Date()
  ): Promise<Subscription> {
    if (!subscription.actif) {
      return this.cancelSubscriptionReminder(subscription);
    }

    const triggerDate = computeReminderDate(
      subscription.prochaine_date,
      subscription.jours_rappel,
      this.config.reminderTime
    );

    if (triggerDate.getTime() <= now.getTime()) {
      return this.cancelSubscriptionReminder(subscription);
    }

    const granted = await this.adapter.requestPermissionsIfNeeded();
    if (!granted) {
      return subscription;
    }

    const cleaned = await this.cancelSubscriptionReminder(subscription);
    const message = buildReminderMessage(cleaned, this.config.currencySymbol);
    const notificationId = await this.adapter.schedule({
      title: message.title,
      body: message.body,
      triggerDate,
      subscriptionId: cleaned.id,
    });

    return {
      ...cleaned,
      notification_id: notificationId,
    };
  }

  async updateSubscriptionReminder(
    subscription: Subscription,
    now: Date = new Date()
  ): Promise<Subscription> {
    if (!subscription.actif) {
      return this.cancelSubscriptionReminder(subscription);
    }
    return this.scheduleSubscriptionReminder(subscription, now);
  }

  async syncAllReminders(
    subscriptions: Subscription[],
    now: Date = new Date()
  ): Promise<{ subscriptions: Subscription[]; hasChanges: boolean }> {
    let hasChanges = false;
    const nextList: Subscription[] = [];

    for (const sub of subscriptions) {
      let updated: Subscription;
      if (!sub.actif) {
        updated = await this.cancelSubscriptionReminder(sub);
      } else {
        const triggerDate = computeReminderDate(
          sub.prochaine_date,
          sub.jours_rappel,
          this.config.reminderTime
        );
        if (triggerDate.getTime() <= now.getTime()) {
          updated = await this.cancelSubscriptionReminder(sub);
        } else {
          updated = await this.scheduleSubscriptionReminder(sub, now);
        }
      }

      if (updated.notification_id !== sub.notification_id) {
        hasChanges = true;
      }
      nextList.push(updated);
    }

    return { subscriptions: nextList, hasChanges };
  }
}
