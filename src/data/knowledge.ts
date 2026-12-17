// ---------------------------------------------------------------------------
//  Wissen: Glossar, Regeln, Distanzen, Tipps & Geschichte.
//  Regeln variieren je nach Verband und Veranstalter – verbindlich ist immer
//  die Ausschreibung bzw. Wettkampfbesprechung.
// ---------------------------------------------------------------------------

export interface GlossaryEntry {
  term: string;
  short?: string;
  text: string;
  topic: 'allgemein' | 'schwimmen' | 'rad' | 'laufen' | 'training' | 'wettkampf';
}

export const GLOSSARY: GlossaryEntry[] = [
  { term: '70.3', topic: 'allgemein', text: 'Die Mitteldistanz in Meilen: 1,2 Schwimmen + 56 Rad + 13,1 Laufen = 70,3 Meilen (1,9 / 90 / 21,1 km).' },
  {
    term: 'Altersklasse',
    short: 'AK',
    topic: 'wettkampf',
    text: 'Wertungsklasse nach Alter, meist in 5-Jahres-Schritten (z. B. M35 = 35–39 Jahre). Maßgeblich ist in der Regel das Alter am 31. Dezember des Wettkampfjahres.',
  },
  { term: 'Aerolenker', topic: 'rad', text: 'Lenkeraufsatz mit Armauflagen für eine flache, windschnittige Sitzposition – bei Rennen ohne Windschattenfreigabe Standard.' },
  {
    term: 'Aquabike / Aquathlon / Duathlon',
    topic: 'allgemein',
    text: 'Verwandte Multisportformate: Schwimmen + Rad (Aquabike), Schwimmen + Laufen (Aquathlon) bzw. Laufen + Rad + Laufen (Duathlon).',
  },
  {
    term: 'Brick',
    short: 'Koppeltraining',
    topic: 'training',
    text: 'Rad- und Laufeinheit direkt hintereinander. Trainiert das Umstellen der Muskulatur und das „Gummibein“-Gefühl nach dem Radfahren.',
  },
  {
    term: 'CdA',
    topic: 'rad',
    text: 'Luftwiderstandsfläche (Widerstandsbeiwert × Stirnfläche). Typisch auf dem Zeitfahrrad: etwa 0,22–0,30 m². Jedes Hundertstel spart auf 180 km spürbar Zeit.',
  },
  {
    term: 'CSS',
    short: 'Critical Swim Speed',
    topic: 'schwimmen',
    text: 'Schwellentempo im Schwimmen, berechnet aus einem 400-m- und einem 200-m-Test: (400 − 200) / (t400 − t200). Basis für Trainingsbereiche.',
  },
  {
    term: 'Cut-off',
    short: 'Zeitlimit',
    topic: 'wettkampf',
    text: 'Zeitlimits für einzelne Disziplinen bzw. das gesamte Rennen. Bei Langdistanzen liegt der Zielschluss häufig bei 15–17 Stunden nach dem Start.',
  },
  { term: 'DNF / DNS / DSQ', topic: 'wettkampf', text: 'Did not finish (aufgegeben), did not start (nicht gestartet), disqualified (disqualifiziert).' },
  {
    term: 'Draft Zone',
    short: 'Windschattenbox',
    topic: 'wettkampf',
    text: 'Zone hinter einem Rad, in der man sich nur zum Überholen aufhalten darf. Länge und Überholzeit legt der Verband fest (häufig 10–12 m und 20–25 Sekunden).',
  },
  { term: 'Flying Mount', topic: 'wettkampf', text: 'Schnelles Aufsteigen aufs Rad mit bereits eingeklickten Schuhen – spart Sekunden, braucht aber Übung.' },
  {
    term: 'FTP',
    short: 'Functional Threshold Power',
    topic: 'rad',
    text: 'Leistung, die etwa eine Stunde gehalten werden kann. Oft geschätzt als 95 % der Durchschnittsleistung eines 20-Minuten-Tests.',
  },
  {
    term: 'Hungerast',
    short: 'Bonk',
    topic: 'training',
    text: 'Leistungseinbruch durch leere Kohlenhydratspeicher. Vorbeugen: regelmäßig Kohlenhydrate zuführen – im Wettkampf je nach Dauer 30–90+ g pro Stunde.',
  },
  {
    term: 'IF',
    short: 'Intensity Factor',
    topic: 'rad',
    text: 'Verhältnis aus Normalized Power und FTP. Typisch: Olympisch ~0,85–0,95, Mitteldistanz ~0,75–0,85, Langdistanz ~0,65–0,78.',
  },
  { term: 'Kadenz', topic: 'training', text: 'Tritt- (Rad) bzw. Schrittfrequenz (Laufen) pro Minute. Viele Athlet:innen fahren 80–95 U/min und laufen mit 165–185 Schritten/min.' },
  { term: 'Langdistanz', topic: 'allgemein', text: '3,8 km Schwimmen, 180 km Rad, 42,2 km Laufen. „IRONMAN“ ist ein Markenname – die Distanz heißt allgemein Langdistanz.' },
  {
    term: 'LTHR',
    short: 'Laktatschwellen-Puls',
    topic: 'training',
    text: 'Herzfrequenz an der Laktatschwelle, z. B. aus einem 30-Minuten-Lauftest (Mittelwert der letzten 20 Minuten). Grundlage für Pulszonen.',
  },
  { term: 'Massenstart', topic: 'wettkampf', text: 'Alle Athlet:innen (oder eine Startwelle) starten gleichzeitig ins Wasser – intensiv, eng und mit viel Körperkontakt.' },
  { term: 'Negativ-Split', topic: 'training', text: 'Die zweite Hälfte einer Strecke schneller als die erste – meist die effizienteste Renneinteilung.' },
  {
    term: 'Neoprenregel',
    topic: 'schwimmen',
    text: 'Wassertemperatur-Grenzwerte für den Neoprenanzug. Beispiel IRONMAN-Altersklassen: bis 24,5 °C erlaubt, 24,6–28,8 °C freiwillig ohne Wertungsanspruch, ab 28,9 °C verboten.',
  },
  {
    term: 'NP',
    short: 'Normalized Power',
    topic: 'rad',
    text: 'Gewichtete Durchschnittsleistung, die Leistungsspitzen stärker berücksichtigt – spiegelt die physiologische Belastung besser als der reine Durchschnitt.',
  },
  { term: 'Pacing', topic: 'training', text: 'Kräfteeinteilung über das Rennen. Klassischer Fehler: zu hart radeln und auf der Laufstrecke einbrechen.' },
  { term: 'Penalty Box', topic: 'wettkampf', text: 'Strafzone an der Radstrecke, in der Zeitstrafen (z. B. für Windschattenfahren) abgesessen werden.' },
  {
    term: 'Rolling Start',
    topic: 'wettkampf',
    text: 'Startformat, bei dem Athlet:innen in kleinen Gruppen nacheinander ins Wasser gehen; die Zeit läuft ab Überqueren der Startmatte.',
  },
  { term: 'Roll-down', topic: 'wettkampf', text: 'Vergabe nicht angenommener WM-Startplätze (Slots) an die Nächstplatzierten einer Altersklasse.' },
  { term: 'Slot', topic: 'wettkampf', text: 'Qualifikationsplatz für eine Weltmeisterschaft, vergeben pro Altersklasse.' },
  {
    term: 'Special Needs',
    topic: 'wettkampf',
    text: 'Beutel mit persönlicher Verpflegung oder Ausrüstung, die bei Langdistanzen etwa zur Hälfte der Rad- und Laufstrecke bereitstehen.',
  },
  { term: 'Sighting', topic: 'schwimmen', text: 'Kurzes Hochschauen beim Freiwasserschwimmen, um die Richtung zu kontrollieren – am besten im Rhythmus alle 6–10 Züge.' },
  { term: 'Swimrun', topic: 'allgemein', text: 'Abwechselnd Schwimmen und Laufen über viele Abschnitte, meist im Zweierteam und in derselben Ausrüstung.' },
  { term: 'T1 / T2', topic: 'wettkampf', text: 'Erster Wechsel (Schwimmen → Rad) und zweiter Wechsel (Rad → Laufen). Die Wechselzeiten zählen zur Gesamtzeit.' },
  { term: 'Tapering', topic: 'training', text: 'Reduktion des Trainingsumfangs vor einem Hauptwettkampf (typisch 1–3 Wochen), bei weitgehend erhaltener Intensität.' },
  { term: 'TSS', short: 'Training Stress Score', topic: 'training', text: 'Belastungsmaß: Dauer in Stunden × IF² × 100. Eine Stunde exakt an der Schwelle ergibt 100 TSS.' },
  {
    term: 'CTL / ATL / TSB',
    short: 'Fitness, Ermüdung, Form',
    topic: 'training',
    text: 'Modell zur Trainingsbelastung: CTL ist der gleitende 42-Tage-Schnitt der täglichen Belastung (TSS) und steht für „Fitness“, ATL der 7-Tage-Schnitt für „Ermüdung“. TSB = CTL − ATL beschreibt die „Form“ – im Aufbau meist negativ, am Renntag leicht positiv.',
  },
  {
    term: 'VDOT',
    topic: 'laufen',
    text: 'Leistungswert nach dem Trainingssystem von Jack Daniels, berechnet aus Wettkampfzeiten. Daraus lassen sich Trainingstempi und Zielzeiten ableiten.',
  },
  { term: 'VO₂max', topic: 'training', text: 'Maximale Sauerstoffaufnahme pro Minute und Kilogramm Körpergewicht – ein Maß für die aerobe Kapazität.' },
  {
    term: 'Wechselbeutel',
    topic: 'wettkampf',
    text: 'Bei vielen Mittel- und Langdistanzen wird die Ausrüstung für Rad (Swim-to-Bike) und Lauf (Bike-to-Run) in Beuteln statt am Rad deponiert.',
  },
  {
    term: 'Gel',
    topic: 'wettkampf',
    text: 'Konzentrierte Kohlenhydrate zum Schlucken, meist 20–30 g pro Portion. Im Wettkampf am besten mit Wasser einnehmen – und vorher im Training testen.',
  },
  {
    term: 'Kona',
    topic: 'allgemein',
    text: 'Kailua-Kona auf Hawaii: Geburtsort des Langdistanz-Mythos und traditioneller Austragungsort der IRONMAN-Weltmeisterschaft – berüchtigt für Hitze, Wind und Lavafelder.',
  },
  {
    term: 'Kraul',
    short: 'Freistil',
    topic: 'schwimmen',
    text: 'Schnellste Schwimmlage und Standard im Triathlon. Erlaubt ist aber jede Lage – wer zwischendurch Brust schwimmt, um sich zu orientieren oder zu erholen, macht nichts falsch.',
  },
  {
    term: 'Laktatschwelle',
    topic: 'training',
    text: 'Belastung, ab der das Laktat im Blut deutlich ansteigt. Darüber ermüdet man schnell – deshalb ist sie ein zentraler Bezugspunkt für Trainingsbereiche und Renntempo.',
  },
  {
    term: 'Pull Buoy',
    topic: 'schwimmen',
    text: 'Auftriebskörper zwischen den Oberschenkeln im Schwimmtraining: Die Beine treiben, die Arme arbeiten. Ähnelt dem Auftrieb im Neoprenanzug.',
  },
  {
    term: 'Split',
    short: 'Zwischenzeit',
    topic: 'wettkampf',
    text: 'Zeit für eine Disziplin oder einen Abschnitt. Die Splits zeigen, wo im Rennen Zeit gewonnen oder verloren wurde.',
  },
  {
    term: 'Windschattenfreigabe',
    short: 'Draft-legal',
    topic: 'wettkampf',
    text: 'Rennen, in denen Windschatten auf dem Rad erlaubt ist – etwa Elite-Rennen über die Sprint- und Olympische Distanz. Gefahren wird dann meist mit Rennrad statt Zeitfahrrad.',
  },
  {
    term: 'Zeitfahrrad',
    short: 'TT-Rad',
    topic: 'rad',
    text: 'Rad mit aerodynamischem Rahmen, steilerem Sitzwinkel und Aerolenker. Im Triathlon ohne Windschattenfreigabe die schnellste Wahl auf flachen und welligen Strecken.',
  },
  {
    term: 'Zone 2',
    short: 'Grundlage',
    topic: 'training',
    text: 'Lockerer Grundlagenbereich, in dem man sich noch unterhalten kann. Der größte Teil des Ausdauertrainings findet hier statt.',
  },
  { term: 'Wellenstart', topic: 'wettkampf', text: 'Start in mehreren zeitversetzten Gruppen (z. B. nach Altersklasse) – entzerrt das Feld im Wasser.' },
];

export const DISTANCES = [
  { name: 'Super-Sprint', swim: '0,4 km', bike: '10 km', run: '2,5 km', note: 'kompakte Distanzen, häufig mit mehreren Runden' },
  { name: 'Sprint', swim: '0,75 km', bike: '20 km', run: '5 km', note: 'ideal für den Einstieg' },
  { name: 'Olympisch', swim: '1,5 km', bike: '40 km', run: '10 km', note: 'olympische Distanz seit Sydney 2000' },
  { name: 'Mitteldistanz', swim: '1,9 km', bike: '90 km', run: '21,1 km', note: 'auch „70.3“ genannt' },
  { name: 'Langdistanz', swim: '3,8 km', bike: '180 km', run: '42,2 km', note: 'die Königsdisziplin' },
];

export interface RuleCard {
  title: string;
  text: string;
  icon: 'wetsuit' | 'draft' | 'helmet' | 'number' | 'litter' | 'music' | 'torso' | 'help';
}

export const RULES: RuleCard[] = [
  {
    title: 'Neoprenanzug',
    icon: 'wetsuit',
    text: 'Ob ein Neo erlaubt ist, hängt von Wassertemperatur, Distanz und Verband ab. Bei IRONMAN-Rennen gilt für Altersklassen: bis 24,5 °C erlaubt, 24,6–28,8 °C freiwillig ohne Platzierungsanspruch, darüber verboten. Die Entscheidung fällt am Renntag.',
  },
  {
    title: 'Windschattenverbot',
    icon: 'draft',
    text: 'In den meisten Altersklassenrennen darf nicht im Windschatten gefahren werden. Halte Abstand zum Vorderrad, überhole zügig und lass dich nach dem Überholtwerden zurückfallen. Verstöße bedeuten Zeitstrafen.',
  },
  {
    title: 'Helmpflicht',
    icon: 'helmet',
    text: 'Der Helm muss geschlossen sein, bevor du dein Rad aus dem Ständer nimmst, und bleibt zu, bis das Rad wieder abgestellt ist.',
  },
  {
    title: 'Startnummer',
    icon: 'number',
    text: 'Die Startnummer ist meist auf dem Rad hinten und beim Laufen vorne gut sichtbar zu tragen. Ein Startnummernband macht den Wechsel einfach.',
  },
  {
    title: 'Müll & Verpflegung',
    icon: 'litter',
    text: 'Abfall nur in den markierten Verpflegungs- bzw. Müllzonen entsorgen. Wegwerfen außerhalb wird bestraft.',
  },
  {
    title: 'Keine Kopfhörer',
    icon: 'music',
    text: 'Kopfhörer und Musik sind im Wettkampf in der Regel verboten – du musst Anweisungen von Kampfrichter:innen und Helfer:innen hören können.',
  },
  {
    title: 'Oberkörper bedeckt',
    icon: 'torso',
    text: 'Auf der Rad- und Laufstrecke muss der Oberkörper bei vielen Rennen bedeckt sein. Ein Einteiler mit Ärmeln oder Trägern ist ideal.',
  },
  {
    title: 'Fremde Hilfe',
    icon: 'help',
    text: 'Unterstützung von außen (z. B. Verpflegung durch Freunde außerhalb der Zonen) ist meist nicht erlaubt. Ausnahme: Rennen mit Support-Crew wie viele Xtreme-Triathlons.',
  },
];

export interface Tip {
  title: string;
  text: string;
  d: 'swim' | 'bike' | 'run' | 'mind';
}

export const TIPS: Tip[] = [
  {
    d: 'swim',
    title: 'Ruhig starten',
    text: 'Die ersten 200 m entscheiden über den Puls der nächsten Stunde. Suche dir einen freien Platz am Rand und finde deinen Rhythmus, bevor du Tempo machst.',
  },
  { d: 'swim', title: 'Orientierung üben', text: 'Präge dir markante Punkte an Land ein (Kirchturm, Hotel, Baum) – Bojen sind aus Wasserhöhe oft schwer zu sehen.' },
  { d: 'swim', title: 'Wasserschatten nutzen', text: 'Im Wasser ist Windschatten erlaubt: Hinter oder seitlich hinter den Füßen anderer schwimmst du spürbar leichter.' },
  { d: 'bike', title: 'Nach Leistung oder Gefühl', text: 'Fahre die erste Stunde bewusst kontrolliert. Wer am Rad überzieht, bezahlt auf der Laufstrecke doppelt.' },
  { d: 'bike', title: 'Essen nach Uhr', text: 'Verpflege dich nach Zeitplan, nicht nach Hunger – z. B. alle 20 Minuten eine Portion Kohlenhydrate.' },
  { d: 'bike', title: 'Aero bleiben', text: 'Die beste Aero-Position ist die, die du über die ganze Distanz halten kannst. Teste sie in langen Trainingsfahrten.' },
  { d: 'run', title: 'Langsam loslaufen', text: 'Nach dem Rad fühlt sich zu schnell oft „normal“ an. Kontrolliere die ersten Kilometer mit Uhr oder Puls.' },
  { d: 'run', title: 'Kühlen bei Hitze', text: 'Eis in die Kappe, Schwämme in den Einteiler, Wasser über Nacken und Unterarme – Kühlung spart Energie.' },
  { d: 'run', title: 'Gehen ist erlaubt', text: 'Kurze Gehpassagen an den Verpflegungsstellen helfen beim Trinken und können den Marathon schneller machen.' },
  { d: 'mind', title: 'In Abschnitten denken', text: 'Teile das Rennen in kleine Ziele: bis zur nächsten Boje, zur nächsten Verpflegung, zum nächsten Kilometer.' },
  { d: 'mind', title: 'Nichts Neues am Renntag', text: 'Kein neues Frühstück, keine neuen Schuhe, kein neues Gel – alles muss im Training getestet sein.' },
  { d: 'mind', title: 'Plan B haben', text: 'Platten, Hitze, Magenprobleme: Wer vorher überlegt, wie er reagiert, bleibt im Rennen gelassener.' },
];

export const TRANSITION_STEPS = [
  { t: 'Vorbereiten', text: 'Rad mit leichtem Gang einhängen, Helm offen auf dem Lenker, Sonnenbrille geöffnet im Helm.' },
  { t: 'Wege merken', text: 'Laufwege von Swim-In zum Rad und von Bike-In zum Laufausgang am Vortag ablaufen. Markierungspunkte suchen.' },
  { t: 'Neo im Laufen', text: 'Schon auf dem Weg zum Rad Reißverschluss öffnen und den Neo bis zur Hüfte herunterziehen.' },
  { t: 'Helm zuerst', text: 'Erst Helm aufsetzen und schließen, dann das Rad aus dem Ständer nehmen.' },
  { t: 'Aufsteigen', text: 'Erst hinter der Aufsteigelinie aufsteigen – mit Schuhen am Rad oder klassisch mit Schuhen an den Füßen.' },
  { t: 'Absteigen', text: 'Vor der Absteigelinie runter vom Rad, Rad zurück an den eigenen Platz – erst dann Helm öffnen.' },
  { t: 'Laufschuhe', text: 'Schnellschnürsenkel und ein wenig Vaseline sparen Zeit und Blasen.' },
  { t: 'Startnummer', text: 'Startnummernband beim Rauslaufen umdrehen – die Nummer muss beim Laufen vorn zu sehen sein.' },
];

export const RACE_WEEK = [
  { day: '−7', title: 'Letzter Formcheck', text: 'Eine kurze, knackige Einheit pro Disziplin im Wettkampftempo. Danach Umfang deutlich reduzieren.' },
  { day: '−5', title: 'Material-Check', text: 'Rad ein letztes Mal warten lassen, neue Reifen eingefahren? Ersatzteile und Checkliste vorbereiten.' },
  { day: '−3', title: 'Kohlenhydrate', text: 'Kohlenhydratanteil der Ernährung erhöhen, ballaststoffarm essen, genug trinken.' },
  { day: '−2', title: 'Anreise & Startunterlagen', text: 'Startunterlagen abholen, Wettkampfbesprechung besuchen, Strecke anschauen.' },
  { day: '−1', title: 'Check-in', text: 'Rad und Beutel einchecken, kurz locker bewegen, früh ins Bett. Wecker stellen!' },
  { day: '0', title: 'Race Day', text: 'Frühstück ~3 h vor dem Start, Reifendruck prüfen, Flaschen ans Rad, ruhig bleiben – du bist bereit.' },
];

export const HISTORY = [
  { year: '1974', text: 'Am 25. September findet in der Mission Bay von San Diego (USA) einer der ersten modernen Triathlons statt.' },
  { year: '1978', text: 'Erster Ironman auf Oahu (Hawaii): 15 Starter, 12 erreichen das Ziel. Die Idee: drei bestehende Ausdauerrennen der Insel an einem Tag.' },
  { year: '1981', text: 'Das Rennen zieht nach Kailua-Kona auf Big Island – Lava, Hitze und Wind schreiben fortan Geschichte.' },
  { year: '1982', text: 'Julie Moss kriecht erschöpft über die Ziellinie. Die TV-Bilder machen den Ironman weltberühmt.' },
  { year: '1989', text: 'Die ersten offiziellen Triathlon-Weltmeisterschaften der ITU (heute World Triathlon) finden in Avignon statt.' },
  { year: '1996', text: 'In Roth bleibt Lothar Leder als erster Mensch auf der Langdistanz unter 8 Stunden (7:57:02).' },
  { year: '2000', text: 'Triathlon feiert in Sydney seine olympische Premiere über die Olympische Distanz.' },
  { year: '2016', text: 'Paratriathlon ist in Rio de Janeiro erstmals Teil der Paralympischen Spiele.' },
  { year: '2021', text: 'In Tokio wird die Mixed-Staffel erstmals olympisch – kurze, spektakuläre Rennen mit vier Athlet:innen pro Team.' },
];

/** Original motivational lines (no attribution) */
export const QUOTES = [
  'Schwimmen. Radeln. Laufen. Wiederholen.',
  'Die Startlinie ist der mutigste Ort des Tages – die Ziellinie der schönste.',
  'Kopf runter, Kadenz hoch, Blick nach vorn.',
  'Jeder Kilometer im Training ist ein Versprechen an deinen Renntag.',
  'Ruhig schwimmen, klug radeln, mutig laufen.',
  'Wer sich verpflegt, bevor er Hunger hat, läuft am Ende noch.',
  'Es wird nicht leichter – du wirst stärker.',
  'Heute ein Training, morgen eine Geschichte.',
  'Disziplin ist, wenn der Wecker klingelt und du trotzdem aufstehst.',
  'Drei Sportarten. Ein Ziel. Deins.',
  'Der Wind ist für alle gleich – nur die Einstellung macht den Unterschied.',
  'Kleine Schritte, großer Tag.',
];

export function dailyQuote(date = new Date()): string {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start.getTime()) / 86_400_000);
  return QUOTES[day % QUOTES.length];
}

export function dailyFact(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start.getTime()) / 86_400_000);
  return HISTORY[(day * 7) % HISTORY.length];
}
