export type Frequence = "mensuel" | "annuel" | "hebdomadaire";

export interface Subscription {
  id: string;
  nom: string;
  montant: number;
  frequence: Frequence;
  prochaine_date: string; // Format calendaire local "YYYY-MM-DD"
  est_essai_gratuit: boolean;
  jours_rappel: number;
  actif: boolean;
  notification_id: string | null;
}

export interface SubscriptionDraft {
  nom: string;
  montant: number;
  frequence: Frequence;
  prochaine_date: string;
  est_essai_gratuit: boolean;
  jours_rappel: number;
  actif: boolean;
}
