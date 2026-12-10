import AsyncStorage from "@react-native-async-storage/async-storage";
import { Subscription } from "../types/subscription";

export interface AppSettings {
  currencySymbol: string;
  defaultReminderDays: number;
  reminderTime: string; // Format "HH:MM"
  showPaused: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  currencySymbol: "€",
  defaultReminderDays: 2,
  reminderTime: "09:00",
  showPaused: true,
};

export const STORAGE_KEYS = {
  SUBSCRIPTIONS: "@subtracker/subscriptions_v1",
  SETTINGS: "@subtracker/settings_v1",
} as const;

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const asyncStorageAdapter: KeyValueStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};

export class SubscriptionStorageService {
  constructor(private readonly storage: KeyValueStorage = asyncStorageAdapter) {}

  async loadSubscriptions(): Promise<Subscription[]> {
    const raw = await this.storage.getItem(STORAGE_KEYS.SUBSCRIPTIONS);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as Subscription[]) : [];
    } catch {
      return [];
    }
  }

  async saveSubscriptions(subscriptions: Subscription[]): Promise<void> {
    await this.storage.setItem(
      STORAGE_KEYS.SUBSCRIPTIONS,
      JSON.stringify(subscriptions)
    );
  }

  async loadSettings(): Promise<AppSettings> {
    const raw = await this.storage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        currencySymbol:
          typeof parsed.currencySymbol === "string" && parsed.currencySymbol.trim()
            ? parsed.currencySymbol.trim()
            : DEFAULT_APP_SETTINGS.currencySymbol,
        defaultReminderDays:
          typeof parsed.defaultReminderDays === "number" &&
          Number.isFinite(parsed.defaultReminderDays)
            ? Math.max(0, Math.floor(parsed.defaultReminderDays))
            : DEFAULT_APP_SETTINGS.defaultReminderDays,
        reminderTime:
          typeof parsed.reminderTime === "string" &&
          /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.reminderTime)
            ? parsed.reminderTime
            : DEFAULT_APP_SETTINGS.reminderTime,
        showPaused:
          typeof parsed.showPaused === "boolean"
            ? parsed.showPaused
            : DEFAULT_APP_SETTINGS.showPaused,
      };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await this.storage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }
}
