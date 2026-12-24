// Fabrique un fichier .ics (calendrier) pour une dépense fixe. Rien n'est envoyé : c'est un simple fichier.
import { jourPlus } from './calculs.js';

export const RAPPELS = { veille: ['La veille à 9 h', '-PT15H'], jour: ['Le jour même à 9 h', 'PT9H'], semaine: ['Une semaine avant, à 9 h', '-P6DT15H'] };

const colle = (iso) => iso.replace(/-/g, '');
const proteger = (t) => t.replace(/[\r\n]+/g, ' ').replace(/([\\;,])/g, '\\$1');

// Le format limite chaque ligne à 75 octets ; la suite commence par une espace.
function plier(ligne) {
  const octets = new TextEncoder();
  const lignes = [''];
  for (const c of ligne) {
    if (octets.encode(lignes[lignes.length - 1] + c).length > 74) lignes.push(' ');
    lignes[lignes.length - 1] += c;
  }
  return lignes.join('\r\n');
}

// Du 29 au 31, un mois trop court utilise son dernier jour, comme dans l'application.
function repetition({ rythme, debut, fin }) {
  if (rythme === 'une') return null;
  const jour = Number(debut.slice(8));
  const jours = jour === 31 ? ';BYMONTHDAY=-1' : jour > 28 ? `;BYMONTHDAY=${[28, 29, 30].filter((j) => j <= jour).join(',')};BYSETPOS=-1` : '';
  const base = {
    semaine: 'FREQ=WEEKLY',
    mois: `FREQ=MONTHLY${jours}`,
    trimestre: `FREQ=MONTHLY;INTERVAL=3${jours}`,
    annee: `FREQ=YEARLY${debut.endsWith('-02-29') ? ';BYMONTH=2;BYMONTHDAY=-1' : ''}`,
  }[rythme];
  return `RRULE:${base}${fin ? `;UNTIL=${colle(fin)}` : ''}`;
}

// date = prochaine échéance ; montant = texte à montrer, ou vide pour rester discret.
export function creerIcs(fixe, date, rappel, montant = '', maintenant = new Date()) {
  const titre = proteger(montant ? `${fixe.nom} : ${montant}` : fixe.nom);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My-My//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${fixe.id}@my-my`, `DTSTAMP:${maintenant.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${colle(date)}`, `DTEND;VALUE=DATE:${colle(jourPlus(date, 1))}`, repetition(fixe), `SUMMARY:${titre}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${titre}`, `TRIGGER:${RAPPELS[rappel][1]}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).map(plier).join('\r\n') + '\r\n';
}
