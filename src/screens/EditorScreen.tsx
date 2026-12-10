import React, { useState } from "react";
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  Categorie,
  Frequence,
  Subscription,
  SubscriptionDraft,
} from "../types/subscription";
import {
  CATEGORIES,
  formatLocalDateIso,
  normalizeCategory,
  parseIsoDateParts,
} from "../services/subscriptionMath";

interface EditorScreenProps {
  initialSubscription?: Subscription | null;
  defaultReminderDays: number;
  currencySymbol: string;
  onCancel: () => void;
  onSave: (draft: SubscriptionDraft, existingId?: string) => Promise<void> | void;
  onDelete?: (subscriptionId: string) => Promise<void> | void;
}

const FREQUENCIES: Frequence[] = ["mensuel", "annuel", "hebdomadaire"];
const REMINDER_PRESETS = [0, 1, 2, 3, 7];

export const EditorScreen: React.FC<EditorScreenProps> = ({
  initialSubscription,
  defaultReminderDays,
  currencySymbol,
  onCancel,
  onSave,
  onDelete,
}) => {
  const isEditing = Boolean(initialSubscription);

  const [nom, setNom] = useState<string>(initialSubscription?.nom ?? "");
  const [montantText, setMontantText] = useState<string>(
    initialSubscription ? String(initialSubscription.montant) : ""
  );
  const [frequence, setFrequence] = useState<Frequence>(
    initialSubscription?.frequence ?? "mensuel"
  );
  const [categorie, setCategorie] = useState<Categorie>(
    initialSubscription ? normalizeCategory(initialSubscription.categorie) : "Autre"
  );
  const [prochaineDate, setProchaineDate] = useState<string>(
    initialSubscription?.prochaine_date ?? formatLocalDateIso()
  );
  const [estEssaiGratuit, setEstEssaiGratuit] = useState<boolean>(
    initialSubscription?.est_essai_gratuit ?? false
  );
  const [joursRappel, setJoursRappel] = useState<number>(
    initialSubscription?.jours_rappel ?? defaultReminderDays
  );
  const [actif, setActif] = useState<boolean>(initialSubscription?.actif ?? true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const handleSubmit = async () => {
    const cleanName = nom.trim();
    if (!cleanName) {
      setError("Indiquez le nom de l'abonnement.");
      return;
    }

    const parsedAmount = Number(montantText.replace(",", ".").trim());
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setError("Saisissez un montant valide (ex. : 9.99).");
      return;
    }

    try {
      parseIsoDateParts(prochaineDate);
    } catch {
      setError("Saisissez une date valide au format AAAA-MM-JJ (ex. : 2026-12-25).");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSave(
        {
          nom: cleanName,
          montant: Math.round((parsedAmount + Number.EPSILON) * 100) / 100,
          frequence,
          categorie,
          prochaine_date: prochaineDate.trim(),
          est_essai_gratuit: estEssaiGratuit,
          jours_rappel: Math.max(0, Math.floor(joursRappel)),
          actif,
        },
        initialSubscription?.id
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={onCancel} disabled={submitting}>
          <Text style={styles.cancelText}>Annuler</Text>
        </Pressable>
        <Text style={styles.topTitle}>
          {isEditing ? "Modifier l'abonnement" : "Nouvel abonnement"}
        </Text>
        <Pressable
          onPress={() => void handleSubmit()}
          disabled={submitting}
          style={[styles.saveBtn, submitting && styles.disabled]}
        >
          <Text style={styles.saveBtnText}>Valider</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.label}>Nom du service</Text>
          <TextInput
            value={nom}
            onChangeText={setNom}
            placeholder="Ex. : Musique, Cloud, Salle de sport"
            placeholderTextColor="#9CA3AF"
            style={styles.input}
          />

          <Text style={styles.label}>Montant ({currencySymbol})</Text>
          <TextInput
            value={montantText}
            onChangeText={setMontantText}
            placeholder="0.00"
            placeholderTextColor="#9CA3AF"
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <Text style={styles.label}>Catégorie</Text>
          <View style={styles.chipsRow}>
            {CATEGORIES.map((cat) => {
              const active = categorie === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategorie(cat)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Fréquence</Text>
          <View style={styles.chipsRow}>
            {FREQUENCIES.map((freq) => {
              const active = frequence === freq;
              return (
                <Pressable
                  key={freq}
                  onPress={() => setFrequence(freq)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {freq}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Prochaine échéance (AAAA-MM-JJ)</Text>
          <TextInput
            value={prochaineDate}
            onChangeText={setProchaineDate}
            placeholder="2026-12-25"
            placeholderTextColor="#9CA3AF"
            style={styles.input}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Rappel avant échéance</Text>
          <View style={styles.chipsRow}>
            {REMINDER_PRESETS.map((days) => {
              const active = joursRappel === days;
              const text =
                days === 0 ? "Jour J" : days === 1 ? "1 jour" : `${days} jours`;
              return (
                <Pressable
                  key={days}
                  onPress={() => setJoursRappel(days)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {text}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Période d'essai gratuit</Text>
            <Switch value={estEssaiGratuit} onValueChange={setEstEssaiGratuit} />
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Abonnement actif (compté dans les totaux)</Text>
            <Switch value={actif} onValueChange={setActif} />
          </View>
        </View>

        {isEditing && initialSubscription && onDelete && (
          <Pressable
            onPress={() => void onDelete(initialSubscription.id)}
            disabled={submitting}
            style={styles.deleteBtn}
          >
            <Text style={styles.deleteBtnText}>Supprimer cet abonnement</Text>
          </Pressable>
        )}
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
  cancelText: { fontSize: 15, color: "#6B7280", fontWeight: "500" },
  topTitle: { fontSize: 17, fontWeight: "700", color: "#111827" },
  saveBtn: {
    backgroundColor: "#111827",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  saveBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  errorBox: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FCA5A5",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  errorText: { color: "#991B1B", fontSize: 13, fontWeight: "500" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  label: { fontSize: 13, fontWeight: "700", color: "#111827" },
  input: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111827",
  },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  chipActive: { backgroundColor: "#111827", borderColor: "#111827" },
  chipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
  chipTextActive: { color: "#FFFFFF" },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 4,
    gap: 12,
  },
  switchLabel: { flex: 1, fontSize: 14, fontWeight: "600", color: "#111827" },
  deleteBtn: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  deleteBtnText: { color: "#B91C1C", fontSize: 14, fontWeight: "700" },
});
