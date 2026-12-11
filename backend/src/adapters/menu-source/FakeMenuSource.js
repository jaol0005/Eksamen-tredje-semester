// Testkilde til ugens menu: faste danske retter. Den samme dato giver altid den samme ret, så tests og
// skærmbilleder kan gentages.
import { MenuSource } from './MenuSource.js';
import { addDaysToDate, danishWeekday } from '../../lib/time.js';

// To faste ugeplaner (mandag–fredag), der skifter hver anden uge.
const WEEKS = [
  [
    { title: 'Stegt flæsk med persillesovs', description: 'Kartofler, rødbeder og dagens salatbar' },
    { title: 'Kyllingelår med citron og timian', description: 'Ovnbagte rodfrugter, bulgursalat og yoghurtdressing' },
    { title: 'Vegetarisk lasagne', description: 'Spinat, ricotta og grøn salat med ristede kerner' },
    { title: 'Ovnbagt laks', description: 'Dildkartofler, ærter og hjemmelavet remoulade' },
    { title: 'Fredagstapas', description: 'Pålæg, oste, tærte, lun ret og dagens kage' },
  ],
  [
    { title: 'Hakkebøf med bløde løg', description: 'Brun sovs, kartofler og surt' },
    { title: 'Thai rød karry', description: 'Kylling eller tofu, jasminris og koriander' },
    { title: 'Falafel og hummus', description: 'Bagte grøntsager, tabouleh og tahindressing' },
    { title: 'Boller i karry', description: 'Ris, rå grønt og mango-chutney' },
    { title: 'Svinemørbrad med svampesauce', description: 'Kartoffelmos, grønne bønner og fredagskage' },
  ],
];

/** Løbende ugenummer siden 1970 (uger starter mandag). */
function weekIndex(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) / 86_400_000 + 3) / 7);
}

export class FakeMenuSource extends MenuSource {
  get name() {
    return 'fake';
  }

  async fetchWeek(from, to) {
    const days = [];
    for (let date = from; date <= to; date = addDaysToDate(date, 1)) {
      if (danishWeekday(date) > 5) continue; // kantinen har lukket i weekenden
      days.push({ date, ...WEEKS[weekIndex(date) % WEEKS.length][danishWeekday(date) - 1] });
    }
    return days;
  }
}
