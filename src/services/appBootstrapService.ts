import { Subscription } from "../types/subscription";
import { SubscriptionNotificationManager } from "./notificationService";
import { AppSettings, SubscriptionStorageService } from "./storageService";
import { formatLocalDateIso, syncAllSubscriptions } from "./subscriptionMath";

export interface BootstrapResult {
  settings: AppSettings;
  subscriptions: Subscription[];
}

export type NotificationManagerFactory = (
  settings: AppSettings
) => SubscriptionNotificationManager;

export class AppBootstrapService {
  constructor(
    private readonly storageService: SubscriptionStorageService,
    private readonly createNotificationManager: NotificationManagerFactory
  ) {}

  async initialize(now: Date = new Date()): Promise<BootstrapResult> {
    const [settings, rawSubscriptions] = await Promise.all([
      this.storageService.loadSettings(),
      this.storageService.loadSubscriptions(),
    ]);

    const todayIso = formatLocalDateIso(now);
    const dateSync = syncAllSubscriptions(rawSubscriptions, todayIso);

    const notificationManager = this.createNotificationManager(settings);
    const notifSync = await notificationManager.syncAllReminders(
      dateSync.subscriptions,
      now
    );

    const finalSubscriptions = notifSync.subscriptions;
    if (dateSync.hasChanges || notifSync.hasChanges) {
      await this.storageService.saveSubscriptions(finalSubscriptions);
    }

    return {
      settings,
      subscriptions: finalSubscriptions,
    };
  }
}
