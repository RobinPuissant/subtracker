import React, { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Categorie, Subscription } from "../types/subscription";
import {
  calculateCategoryBreakdown,
  calculateTotals,
  daysUntilDate,
  formatLocalDateIso,
  getActiveTrials,
  getMonthlyAmount,
  getUpcomingTotal,
  normalizeCategory,
  sortSubscriptions,
  SortMode,
} from "../services/subscriptionMath";

type FilterMode = "all" | "active" | "trials" | "paused";

interface HomeScreenProps {
  subscriptions: Subscription[];
  currencySymbol: string;
  showPaused: boolean;
  onOpenAdd: () => void;
  onEditSubscription: (subscription: Subscription) => void;
  onToggleActive: (subscription: Subscription) => Promise<void> | void;
  onAdvanceSubscription: (subscription: Subscription) => Promise<void> | void;
  onOpenSettings: () => void;
}

function formatCountdown(days: number): string {
  if (days < 0) return "En retard";
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  return `Dans ${days} j`;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  subscriptions,
  currencySymbol,
  showPaused,
  onOpenAdd,
  onEditSubscription,
  onToggleActive,
  onAdvanceSubscription,
  onOpenSettings,
}) => {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [sortMode, setSortMode] = useState<SortMode>("dueDate");
  const [selectedCategory, setSelectedCategory] = useState<Categorie | null>(null);
  const todayIso = formatLocalDateIso();

  const totals = useMemo(() => calculateTotals(subscriptions), [subscriptions]);
  const categoryBreakdown = useMemo(
    () => calculateCategoryBreakdown(subscriptions),
    [subscriptions]
  );
  const upcomingTotal14d = useMemo(
    () => getUpcomingTotal(subscriptions, 14, todayIso),
    [subscriptions, todayIso]
  );
  const activeTrials = useMemo(
    () => getActiveTrials(subscriptions),
    [subscriptions]
  );

  const visibleSubscriptions = useMemo(() => {
    const base = subscriptions.filter((sub) => {
      if (filter === "active" && !sub.actif) return false;
      if (filter === "trials" && !(sub.actif && sub.est_essai_gratuit)) return false;
      if (filter === "paused" && sub.actif) return false;
      if (filter === "all" && !showPaused && !sub.actif) return false;

      if (selectedCategory) {
        return normalizeCategory(sub.categorie) === selectedCategory;
      }
      return true;
    });
    return sortSubscriptions(base, sortMode);
  }, [subscriptions, filter, showPaused, selectedCategory, sortMode]);

  const formatMoney = (amount: number) =>
    `${amount.toFixed(2).replace(".", ",")} ${currencySymbol}`;

  const handleToggleCategoryFilter = (cat: Categorie) => {
    setSelectedCategory((prev) => (prev === cat ? null : cat));
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* En-tête */}
      <View style={styles.header}>
        <View>
          <Text style={styles.appTitle}>Mes Abonnements</Text>
          <Text style={styles.subtitle}>
            {totals.actifsCount} actif{totals.actifsCount > 1 ? "s" : ""} ·{" "}
            {activeTrials.length} essai{activeTrials.length > 1 ? "s" : ""}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable onPress={onOpenSettings} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Réglages</Text>
          </Pressable>
          <Pressable onPress={onOpenAdd} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>+ Ajouter</Text>
          </Pressable>
        </View>
      </View>

      {/* Cartes Totaux */}
      <View style={styles.totalsRow}>
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>Total / mois</Text>
          <Text style={styles.totalValue}>{formatMoney(totals.mensuel)}</Text>
        </View>
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>Total / an</Text>
          <Text style={styles.totalValue}>{formatMoney(totals.annuel)}</Text>
        </View>
      </View>

      {/* Radar 14 jours & Essais */}
      <View style={styles.radarCard}>
        <View>
          <Text style={styles.radarTitle}>Prévu sous 14 jours</Text>
          <Text style={styles.radarSub}>
            {activeTrials.length > 0
              ? `${activeTrials.length} essai(s) gratuit(s) à surveiller avant prélèvement`
              : "Aucun essai gratuit actif"}
          </Text>
        </View>
        <Text style={styles.radarAmount}>{formatMoney(upcomingTotal14d)}</Text>
      </View>

      {/* Récapitulatif par catégorie */}
      <View style={styles.categorySection}>
        <View style={styles.categoryHeaderRow}>
          <Text style={styles.sectionHeading}>Par catégorie (actifs)</Text>
          {selectedCategory && (
            <Pressable onPress={() => setSelectedCategory(null)}>
              <Text style={styles.clearFilterText}>Effacer ({selectedCategory})</Text>
            </Pressable>
          )}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryCardsRow}
        >
          {categoryBreakdown.map((item) => {
            const isSelected = selectedCategory === item.categorie;
            return (
              <Pressable
                key={item.categorie}
                onPress={() => handleToggleCategoryFilter(item.categorie)}
                style={[styles.categoryCard, isSelected && styles.categoryCardSelected]}
              >
                <View style={styles.categoryTop}>
                  <Text
                    style={[
                      styles.categoryName,
                      isSelected && styles.categoryTextSelected,
                    ]}
                  >
                    {item.categorie}
                  </Text>
                  <Text
                    style={[
                      styles.categoryCount,
                      isSelected && styles.categorySubTextSelected,
                    ]}
                  >
                    {item.count}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.categoryMonthly,
                    isSelected && styles.categoryTextSelected,
                  ]}
                >
                  {formatMoney(item.mensuel)}/m
                </Text>
                <Text
                  style={[
                    styles.categoryAnnual,
                    isSelected && styles.categorySubTextSelected,
                  ]}
                >
                  {formatMoney(item.annuel)}/an
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Filtres & Tri */}
      <View style={styles.controlsBlock}>
        <View style={styles.filtersRow}>
          {(
            [
              { key: "all", label: "Tous" },
              { key: "active", label: "Actifs" },
              { key: "trials", label: "Essais" },
              { key: "paused", label: "En pause" },
            ] as { key: FilterMode; label: string }[]
          ).map((tab) => {
            const selected = filter === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setFilter(tab.key)}
                style={[styles.filterChip, selected && styles.filterChipActive]}
              >
                <Text
                  style={[styles.filterText, selected && styles.filterTextActive]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sortRow}>
          <Text style={styles.sortLabel}>Trier par :</Text>
          <Pressable
            onPress={() => setSortMode("dueDate")}
            style={[styles.sortChip, sortMode === "dueDate" && styles.sortChipActive]}
          >
            <Text
              style={[
                styles.sortChipText,
                sortMode === "dueDate" && styles.sortChipTextActive,
              ]}
            >
              Échéance
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSortMode("monthlyDesc")}
            style={[
              styles.sortChip,
              sortMode === "monthlyDesc" && styles.sortChipActive,
            ]}
          >
            <Text
              style={[
                styles.sortChipText,
                sortMode === "monthlyDesc" && styles.sortChipTextActive,
              ]}
            >
              Coût / mois ↓
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Liste ou état vide */}
      {visibleSubscriptions.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Aucun abonnement dans cette vue</Text>
          <Text style={styles.emptyText}>
            Ajoutez un abonnement ou un essai gratuit pour suivre vos échéances
            à venir et vos coûts annuels.
          </Text>
          <Pressable onPress={onOpenAdd} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>+ Ajouter un abonnement</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={visibleSubscriptions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const monthlyEq = getMonthlyAmount(item.montant, item.frequence);
            const daysLeft = daysUntilDate(item.prochaine_date, todayIso);
            const countdownLabel = formatCountdown(daysLeft);
            const soon = item.actif && daysLeft >= 0 && daysLeft <= 7;
            const catLabel = normalizeCategory(item.categorie);

            return (
              <Pressable
                onPress={() => onEditSubscription(item)}
                style={[styles.itemCard, !item.actif && styles.itemCardPaused]}
              >
                <View style={styles.itemLeft}>
                  <View style={styles.titleLine}>
                    <Text
                      style={[styles.itemName, !item.actif && styles.pausedText]}
                      numberOfLines={1}
                    >
                      {item.nom}
                    </Text>
                    <View style={styles.categoryBadge}>
                      <Text style={styles.categoryBadgeText}>{catLabel}</Text>
                    </View>
                    {item.est_essai_gratuit && item.actif && (
                      <View style={styles.trialBadge}>
                        <Text style={styles.trialBadgeText}>Essai</Text>
                      </View>
                    )}
                    {!item.actif && (
                      <View style={styles.pausedBadge}>
                        <Text style={styles.pausedBadgeText}>En pause</Text>
                      </View>
                    )}
                    {soon && (
                      <View style={styles.soonBadge}>
                        <Text style={styles.soonBadgeText}>{countdownLabel}</Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.itemMeta}>
                    {item.prochaine_date} ({countdownLabel}) · {item.frequence} ·
                    Rappel J-{item.jours_rappel}
                  </Text>

                  {item.actif && (
                    <Pressable
                      onPress={() => void onAdvanceSubscription(item)}
                      style={styles.advanceBtn}
                    >
                      <Text style={styles.advanceBtnText}>
                        Avancer d'1 période
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.itemRight}>
                  <Text
                    style={[styles.itemAmount, !item.actif && styles.pausedText]}
                  >
                    {formatMoney(item.montant)}
                  </Text>
                  <Text style={styles.itemSubAmount}>
                    ~{formatMoney(monthlyEq)}/mois
                  </Text>
                  <Switch
                    value={item.actif}
                    onValueChange={() => void onToggleActive(item)}
                  />
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F6F7F9" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  appTitle: { fontSize: 20, fontWeight: "700", color: "#111827" },
  subtitle: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  headerActions: { flexDirection: "row", gap: 8 },
  primaryBtn: {
    backgroundColor: "#111827",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  secondaryBtn: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  secondaryBtnText: { color: "#111827", fontSize: 13, fontWeight: "600" },
  totalsRow: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  totalCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  totalLabel: { fontSize: 12, color: "#6B7280", fontWeight: "500" },
  totalValue: { fontSize: 19, fontWeight: "700", color: "#111827", marginTop: 4 },
  radarCard: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  radarTitle: { fontSize: 13, fontWeight: "700", color: "#111827" },
  radarSub: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  radarAmount: { fontSize: 16, fontWeight: "700", color: "#111827" },
  categorySection: { paddingTop: 10 },
  categoryHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  sectionHeading: { fontSize: 12, fontWeight: "700", color: "#4B5563" },
  clearFilterText: { fontSize: 12, fontWeight: "600", color: "#1D4ED8" },
  categoryCardsRow: { paddingHorizontal: 16, gap: 8 },
  categoryCard: {
    minWidth: 112,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 2,
  },
  categoryCardSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  categoryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  categoryName: { fontSize: 12, fontWeight: "700", color: "#111827" },
  categoryCount: { fontSize: 11, fontWeight: "600", color: "#6B7280" },
  categoryMonthly: { fontSize: 14, fontWeight: "700", color: "#111827", marginTop: 2 },
  categoryAnnual: { fontSize: 11, color: "#6B7280" },
  categoryTextSelected: { color: "#FFFFFF" },
  categorySubTextSelected: { color: "#D1D5DB" },
  controlsBlock: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 8,
  },
  filtersRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  filterChipActive: { backgroundColor: "#111827", borderColor: "#111827" },
  filterText: { fontSize: 12, fontWeight: "600", color: "#374151" },
  filterTextActive: { color: "#FFFFFF" },
  sortRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sortLabel: { fontSize: 12, fontWeight: "600", color: "#4B5563" },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  sortChipActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#1D4ED8",
  },
  sortChipText: { fontSize: 12, fontWeight: "600", color: "#374151" },
  sortChipTextActive: { color: "#1D4ED8", fontWeight: "700" },
  listContent: { padding: 16, paddingTop: 8, gap: 10, paddingBottom: 32 },
  itemCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 12,
  },
  itemCardPaused: { backgroundColor: "#F9FAFB", opacity: 0.85 },
  itemLeft: { flex: 1, gap: 5 },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  itemName: { fontSize: 15, fontWeight: "700", color: "#111827" },
  pausedText: { color: "#6B7280" },
  categoryBadge: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  categoryBadgeText: { fontSize: 11, fontWeight: "600", color: "#374151" },
  trialBadge: {
    backgroundColor: "#DBEAFE",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  trialBadgeText: { fontSize: 11, fontWeight: "700", color: "#1D4ED8" },
  pausedBadge: {
    backgroundColor: "#E5E7EB",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pausedBadgeText: { fontSize: 11, fontWeight: "600", color: "#374151" },
  soonBadge: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  soonBadgeText: { fontSize: 11, fontWeight: "700", color: "#92400E" },
  itemMeta: { fontSize: 12, color: "#6B7280" },
  advanceBtn: {
    alignSelf: "flex-start",
    marginTop: 2,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  advanceBtnText: { fontSize: 11, fontWeight: "600", color: "#111827" },
  itemRight: { alignItems: "flex-end", gap: 4 },
  itemAmount: { fontSize: 15, fontWeight: "700", color: "#111827" },
  itemSubAmount: { fontSize: 11, color: "#6B7280" },
  emptyBox: {
    margin: 16,
    padding: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    gap: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#111827" },
  emptyText: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 19,
  },
});
