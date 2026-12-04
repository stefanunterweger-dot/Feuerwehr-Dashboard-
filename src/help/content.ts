// Hilfetexte für den „?“-Knopf (Fragen und Antworten je Bereich). id = Reiter-ID aus TAB_IDS oder 'allgemein' / 'konto'.
// adminOnly: nur für Administratoren sichtbar. Texte aus dem Code der App erarbeitet und gegengeprüft – bei Änderungen
// an Knöpfen oder Abläufen hier mitziehen.

export interface HelpItem { q: string; a: string; adminOnly?: boolean }
export interface HelpTopic { id: string; title: string; adminOnly?: boolean; items: HelpItem[] }

export const HELP: HelpTopic[] = [];
