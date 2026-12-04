import { WORDS } from "./engine/tokens";
// everything the catalog lists: functions, commands and special symbols, not single digits or punctuation
export const WORDS_FOR_CATALOG = WORDS.filter(w => !/^[0-9.,()\[\]{}+^:"?=<>≠≤≥→ᴇ²³!]$|^⁻¹$/.test(w) && !/^[a-z]$/.test(w) && !/^[LYXr][₀-₉]/.test(w) && !/^\[[A-J]\]$/.test(w));
