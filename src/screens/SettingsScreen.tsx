import React, { useEffect, useState } from "react";
import {
  Clipboard,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Subscription } from "../types/subscription";
import {
  AppSettings,
  exportSubscriptionsToJson,
  parseImportedSubscriptionsJson,
} from "../services/storageService";

const CURRENCY_CHOICES = ["€", "$", "£", "CHF"];
const DEFAULT_REMINDER_CHOICES = [0, 1, 2, 3, 7];
const TIME_CHOICES = ["08:00", "09:00", "12:00", "18:00"];
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

interface SettingsScreenProps {
  settings: AppSettings;
  subscriptions: Subscription[];
  notificationsGranted: boolean;
  onClose: () => void;
  onRefreshPermission: () => Promise<void> | void;
  onSaveSettings: (nextSettings: AppSettings) => Promise<void> | void;
  onRestoreSubscriptions: (restored: Subscription[]) => Promise<void> | void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  subscriptions,
  notificationsGranted,
  onClose,
  onRefreshPermission,
  onSaveSettings,
  onRestoreSubscriptions,
}) => {
  const [currencySymbol, setCurrencySymbol] = useState<string>(settings.currencySymbol);
  const [defaultReminderDays, setDefaultReminderDays] = useState<number>(
    settings.defaultReminderDays
  );
  const [reminderTime, setReminderTime] = useState<string>(settings.reminderTime);
  const [showPaused, setShowPaused] = useState<boolean>(settings.showPaused);

  const [showExportBox, setShowExportBox] = useState<boolean>(false);
  const [exportJsonText, setExportJsonText] = useState<string>("");
  const [importJsonText, setImportJsonText] = useState<string>("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);

  useEffect(() => {
    setCurrencySymbol(settings.currencySymbol);
    setDefaultReminderDays(settings.defaultReminderDays);
    setReminderTime(settings.reminderTime);
    setShowPaused(settings.showPaused);
  }, [settings]);

  const handleSave = async () => {
    const cleanCurrency = currencySymbol.trim();
    if (!cleanCurrency) {
      setErrorMessage("Choisissez ou saisissez un symbole de devise.");
      return;
    }

    const cleanTime = reminderTime.trim();
    if (!TIME_REGEX.test(cleanTime)) {
      setErrorMessage("Saisissez une heure valide au format HH:MM (ex. : 09:00).");
      return;
    }

    setErrorMessage(null);
    setStatusBanner(null);
    setIsSaving(true);
    try {
      await onSaveSettings({
        currencySymbol: cleanCurrency,
        defaultReminderDays,
        reminderTime: cleanTime,
        showPaused,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleShowAndCopyExport = () => {
    setErrorMessage(null);
    const json = exportSubscriptionsToJson(subscriptions);
    setExportJsonText(json);
    setShowExportBox(true);

    try {
      if (Clipboard && typeof Clipboard.setString === "function") {
        Clipboard.setString(json);
        setStatusBanner(
          `Export JSON (${subscriptions.length} abonnement(s)) affiché et copié dans le presse-papiers.`
        );
        return;
      }
    } catch {
      // Fallback silencieux si le presse-papiers n'est pas disponible
    }
    setStatusBanner(
      `Export JSON (${subscriptions.length} abonnement(s)) généré ci-dessous.`
    );
  };

  const handleRestoreBackup = async () => {
    setErrorMessage(null);
    setStatusBanner(null);
    setIsRestoring(true);
    try {
      const parsedSubs = parseImportedSubscriptionsJson(importJsonText);
      await onRestoreSubscriptions(parsedSubs);
      setImportJsonText("");
      setStatusBanner(
        `Sauvegarde restaurée : ${parsedSubs.length} abonnement(s) importé(s).`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible de restaurer cette sauvegarde JSON.";
      setErrorMessage(msg);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={onClose} disabled={isSaving || isRestoring}>
          <Text style={styles.closeText}>Fermer</Text>
        </Pressable>
        <Text style={styles.topTitle}>Réglages</Text>
        <Pressable
          onPress={() => void handleSave()}
          disabled={isSaving || isRestoring}
          style={[styles.saveBadge, (isSaving || isRestoring) && styles.disabled]}
        >
          <Text style={styles.saveText}>Enregistrer</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {statusBanner && (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{statusBanner}</Text>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.permissionHeader}>
            <Text style={styles.sectionTitle}>Permission des notifications</Text>
            <View
              style={[
                styles.statusBadge,
                notificationsGranted ? styles.statusOk : styles.statusOff,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  notificationsGranted ? styles.statusTextOk : styles.statusTextOff,
                ]}
              >
                {notificationsGranted ? "Activées" : "Désactivées"}
              </Text>
            </View>
          </View>

          {!notificationsGranted && (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>
                Les notifications sont désactivées dans le système. Ouvrez les réglages du
                téléphone pour les réactiver.
              </Text>
              <View style={styles.warningActions}>
                <Pressable
                  onPress={() => void Linking.openSettings()}
                  style={styles.linkButton}
                >
                  <Text style={styles.linkButtonText}>Ouvrir les réglages</Text>
                </Pressable>
                <Pressable
                  onPress={() => void onRefreshPermission()}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Vérifier à nouveau</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Rappel par défaut</Text>
          <View style={styles.chipsRow}>
            {DEFAULT_REMINDER_CHOICES.map((days) => {
              const selected = defaultReminderDays === days;
              const label =
                days === 0
                  ? "Le jour même"
                  : days === 1
                  ? "1 jour avant"
                  : `${days} jours avant`;
              return (
                <Pressable
                  key={days}
                  onPress={() => setDefaultReminderDays(days)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Heure des notifications</Text>
          <View style={styles.chipsRow}>
            {TIME_CHOICES.map((presetTime) => {
              const selected = reminderTime === presetTime;
              return (
                <Pressable
                  key={presetTime}
                  onPress={() => setReminderTime(presetTime)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {presetTime}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.customTimeRow}>
            <Text style={styles.inlineLabel}>Heure (HH:MM) :</Text>
            <TextInput
              value={reminderTime}
              onChangeText={setReminderTime}
              placeholder="09:00"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              style={styles.timeInput}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Devise</Text>
          <View style={styles.chipsRow}>
            {CURRENCY_CHOICES.map((symbol) => {
              const selected = currencySymbol === symbol;
              return (
                <Pressable
                  key={symbol}
                  onPress={() => setCurrencySymbol(symbol)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {symbol}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.divider} />

          <View style={styles.switchRow}>
            <Text style={styles.inlineLabel}>Afficher les abonnements en pause</Text>
            <Switch value={showPaused} onValueChange={setShowPaused} />
          </View>
        </View>

        {/* Export & Import JSON */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Sauvegarde & restauration (JSON)</Text>
          <Text style={styles.helperText}>
            Exportez vos abonnements en JSON pour garder une copie, ou collez une sauvegarde
            JSON ci-dessous pour la restaurer.
          </Text>

          <View style={styles.warningActions}>
            <Pressable
              onPress={handleShowAndCopyExport}
              style={styles.linkButton}
            >
              <Text style={styles.linkButtonText}>Afficher / Copier l'export JSON</Text>
            </Pressable>
            {showExportBox && (
              <Pressable
                onPress={() => setShowExportBox(false)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Masquer l'export</Text>
              </Pressable>
            )}
          </View>

          {showExportBox && (
            <TextInput
              value={exportJsonText}
              editable={false}
              multiline
              style={styles.jsonBox}
            />
          )}

          <View style={styles.divider} />

          <Text style={styles.inlineLabel}>Importer / restaurer une sauvegarde JSON</Text>
          <TextInput
            value={importJsonText}
            onChangeText={setImportJsonText}
            placeholder='Collez ici votre JSON (ex. : [{"nom":"Musique","montant":10.99,...}])'
            placeholderTextColor="#9CA3AF"
            multiline
            style={styles.jsonInput}
          />

          <Pressable
            onPress={() => void handleRestoreBackup()}
            disabled={isRestoring}
            style={[styles.restoreBtn, isRestoring && styles.disabled]}
          >
            <Text style={styles.restoreBtnText}>
              {isRestoring ? "Restauration..." : "Restaurer la sauvegarde"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F6F7F9" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  closeText: { fontSize: 15, color: "#6B7280", fontWeight: "500" },
  topTitle: { fontSize: 17, fontWeight: "700", color: "#111827" },
  saveBadge: {
    backgroundColor: "#111827",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  saveText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  errorBox: {
    backgroundColor: "#FEE2E2",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  errorText: { color: "#991B1B", fontSize: 13, fontWeight: "500" },
  infoBox: {
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  infoText: { color: "#1E40AF", fontSize: 13, fontWeight: "500" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  permissionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
  helperText: { fontSize: 12, color: "#6B7280", lineHeight: 17 },
  inlineLabel: { fontSize: 14, fontWeight: "600", color: "#111827" },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusOk: { backgroundColor: "#DCFCE7" },
  statusOff: { backgroundColor: "#FEE2E2" },
  statusText: { fontSize: 12, fontWeight: "600" },
  statusTextOk: { color: "#166534" },
  statusTextOff: { color: "#991B1B" },
  warningBox: {
    backgroundColor: "#FFFBEB",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#FDE68A",
    gap: 10,
  },
  warningText: { fontSize: 13, color: "#92400E", lineHeight: 18 },
  warningActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  linkButton: {
    backgroundColor: "#111827",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  linkButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  secondaryButton: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  secondaryButtonText: { color: "#374151", fontSize: 12, fontWeight: "600" },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  chipSelected: { backgroundColor: "#111827", borderColor: "#111827" },
  chipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
  chipTextSelected: { color: "#FFFFFF" },
  customTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  timeInput: {
    width: 90,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
    textAlign: "center",
  },
  divider: { height: 1, backgroundColor: "#E5E7EB", marginVertical: 4 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  jsonBox: {
    minHeight: 120,
    maxHeight: 200,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    padding: 10,
    fontSize: 11,
    color: "#111827",
    textAlignVertical: "top",
  },
  jsonInput: {
    minHeight: 96,
    maxHeight: 180,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
    color: "#111827",
    textAlignVertical: "top",
  },
  restoreBtn: {
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: "center",
  },
  restoreBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
