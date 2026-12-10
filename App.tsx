import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, SafeAreaView, StyleSheet, Text } from "react-native";
import * as Notifications from "expo-notifications";
import { Subscription, SubscriptionDraft } from "./src/types/subscription";
import {
  AppSettings,
  DEFAULT_APP_SETTINGS,
  SubscriptionStorageService,
} from "./src/services/storageService";
import {
  configureForegroundNotificationBehavior,
  expoNotificationAdapter,
  SubscriptionNotificationManager,
} from "./src/services/notificationService";
import { AppBootstrapService } from "./src/services/appBootstrapService";
import {
  advanceSubscriptionOnce,
  formatLocalDateIso,
  normalizeCategory,
  syncAllSubscriptions,
} from "./src/services/subscriptionMath";
import { HomeScreen } from "./src/screens/HomeScreen";
import { EditorScreen } from "./src/screens/EditorScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";

type ActiveScreen = "home" | "editor" | "settings";

configureForegroundNotificationBehavior();

export default function App() {
  const storageService = useMemo(() => new SubscriptionStorageService(), []);

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [screen, setScreen] = useState<ActiveScreen>("home");
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [notificationsGranted, setNotificationsGranted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const appStateRef = useRef(AppState.currentState);

  const buildManager = useCallback(
    (cfg: AppSettings) =>
      new SubscriptionNotificationManager(expoNotificationAdapter, {
        reminderTime: cfg.reminderTime,
        currencySymbol: cfg.currencySymbol,
      }),
    []
  );

  const refreshPermissionState = useCallback(async () => {
    const perms = await Notifications.getPermissionsAsync();
    const granted = Boolean(
      perms.granted ||
        perms.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
    );
    setNotificationsGranted(granted);
    return granted;
  }, []);

  const runBootstrap = useCallback(async () => {
    const bootstrap = new AppBootstrapService(storageService, buildManager);
    const result = await bootstrap.initialize(new Date());
    setSettings(result.settings);
    setSubscriptions(
      result.subscriptions.map((sub) => ({
        ...sub,
        categorie: normalizeCategory(sub.categorie),
      }))
    );
    await refreshPermissionState();
  }, [buildManager, refreshPermissionState, storageService]);

  useEffect(() => {
    void (async () => {
      try {
        await runBootstrap();
      } finally {
        setLoading(false);
      }
    })();
  }, [runBootstrap]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextState === "active"
      ) {
        void runBootstrap();
      }
      appStateRef.current = nextState;
    });
    return () => sub.remove();
  }, [runBootstrap]);

  const handleSaveSubscription = async (
    draft: SubscriptionDraft,
    existingId?: string
  ) => {
    const now = new Date();
    const manager = buildManager(settings);
    const normalizedDraft: SubscriptionDraft = {
      ...draft,
      categorie: normalizeCategory(draft.categorie),
    };

    const candidate: Subscription = existingId
      ? {
          ...(subscriptions.find((s) => s.id === existingId) ?? {
            id: existingId,
            notification_id: null,
          }),
          ...normalizedDraft,
          id: existingId,
        }
      : {
          id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ...normalizedDraft,
          notification_id: null,
        };

    const syncedSub = existingId
      ? await manager.updateSubscriptionReminder(candidate, now)
      : await manager.scheduleSubscriptionReminder(candidate, now);

    const nextList = existingId
      ? subscriptions.map((s) => (s.id === existingId ? syncedSub : s))
      : [...subscriptions, syncedSub];

    await storageService.saveSubscriptions(nextList);
    setSubscriptions(nextList);
    await refreshPermissionState();
    setEditingSub(null);
    setScreen("home");
  };

  const handleToggleActive = async (target: Subscription) => {
    const now = new Date();
    const manager = buildManager(settings);
    const toggled: Subscription = {
      ...target,
      categorie: normalizeCategory(target.categorie),
      actif: !target.actif,
    };
    const syncedSub = await manager.updateSubscriptionReminder(toggled, now);

    const nextList = subscriptions.map((s) =>
      s.id === target.id ? syncedSub : s
    );
    await storageService.saveSubscriptions(nextList);
    setSubscriptions(nextList);
    await refreshPermissionState();
  };

  const handleAdvanceSubscription = async (target: Subscription) => {
    const now = new Date();
    const manager = buildManager(settings);
    const advanced = advanceSubscriptionOnce({
      ...target,
      categorie: normalizeCategory(target.categorie),
    });
    const syncedSub = await manager.updateSubscriptionReminder(advanced, now);

    const nextList = subscriptions.map((s) =>
      s.id === target.id ? syncedSub : s
    );
    await storageService.saveSubscriptions(nextList);
    setSubscriptions(nextList);
    await refreshPermissionState();
  };

  const handleDeleteSubscription = async (subscriptionId: string) => {
    const manager = buildManager(settings);
    const existing = subscriptions.find((s) => s.id === subscriptionId);
    if (existing) {
      await manager.cancelSubscriptionReminder(existing);
    }

    const nextList = subscriptions.filter((s) => s.id !== subscriptionId);
    await storageService.saveSubscriptions(nextList);
    setSubscriptions(nextList);
    setEditingSub(null);
    setScreen("home");
  };

  const handleSaveSettings = async (nextSettings: AppSettings) => {
    await storageService.saveSettings(nextSettings);
    setSettings(nextSettings);

    const manager = buildManager(nextSettings);
    const notifSync = await manager.syncAllReminders(subscriptions, new Date());
    await storageService.saveSubscriptions(notifSync.subscriptions);
    setSubscriptions(notifSync.subscriptions);
    await refreshPermissionState();
    setScreen("home");
  };

  const handleRestoreSubscriptions = async (restored: Subscription[]) => {
    const now = new Date();
    const manager = buildManager(settings);

    for (const oldSub of subscriptions) {
      await manager.cancelSubscriptionReminder(oldSub);
    }

    const dateSynced = syncAllSubscriptions(restored, formatLocalDateIso(now));
    const notifSynced = await manager.syncAllReminders(
      dateSynced.subscriptions,
      now
    );

    await storageService.saveSubscriptions(notifSynced.subscriptions);
    setSubscriptions(notifSynced.subscriptions);
    await refreshPermissionState();
    setScreen("home");
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.splash}>
        <ActivityIndicator size="large" color="#111827" />
        <Text style={styles.splashText}>Chargement des abonnements...</Text>
      </SafeAreaView>
    );
  }

  if (screen === "editor") {
    return (
      <EditorScreen
        initialSubscription={editingSub}
        defaultReminderDays={settings.defaultReminderDays}
        currencySymbol={settings.currencySymbol}
        onCancel={() => {
          setEditingSub(null);
          setScreen("home");
        }}
        onSave={handleSaveSubscription}
        onDelete={handleDeleteSubscription}
      />
    );
  }

  if (screen === "settings") {
    return (
      <SettingsScreen
        settings={settings}
        subscriptions={subscriptions}
        notificationsGranted={notificationsGranted}
        onClose={() => setScreen("home")}
        onRefreshPermission={refreshPermissionState}
        onSaveSettings={handleSaveSettings}
        onRestoreSubscriptions={handleRestoreSubscriptions}
      />
    );
  }

  return (
    <HomeScreen
      subscriptions={subscriptions}
      currencySymbol={settings.currencySymbol}
      showPaused={settings.showPaused}
      onOpenAdd={() => {
        setEditingSub(null);
        setScreen("editor");
      }}
      onEditSubscription={(sub) => {
        setEditingSub(sub);
        setScreen("editor");
      }}
      onToggleActive={handleToggleActive}
      onAdvanceSubscription={handleAdvanceSubscription}
      onOpenSettings={() => setScreen("settings")}
    />
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F6F7F9",
    gap: 10,
  },
  splashText: { fontSize: 14, color: "#4B5563", fontWeight: "500" },
});
