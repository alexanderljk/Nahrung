# Nahrung

Essensplaner als Web-App: Rezepte entdecken, Woche planen, für mehrere Mahlzeiten vorkochen, Kühlschrank und Tiefkühler im Blick, Einkaufsliste, Kalorien, Protein und Gewicht. Reines HTML und JavaScript, kein Build nötig.

| Datei | Wofür |
|---|---|
| `index.html` | Grundgerüst der Seite |
| `stil.css` | Aussehen, Farben und Schriften |
| `daten.js` | Konto, Speichern, Plan, Vorrat und Vorschläge |
| `abgleich.js` | führt Änderungen von mehreren Geräten zusammen |
| `text.js` | ungefähre Mengen, Packungen und Zutaten aus frei geschriebenem Text |
| `banane.js` | der Bananenknopf |
| `ansichten.js` | was man sieht und antippen kann |
| `schrift/` | die Schrift DM Sans mit Lizenz |
| `rezepte.js` | Zutaten, Rezeptkatalog und was sich einfrieren lässt |
| `sw.js` | damit die App ohne Internet startet |
| `config.js` | Verbindung zu Firebase für die Anmeldung |
| `firestore.rules` | Zugriffsregeln für die Datenbank in Firebase |
| `erinnerung.ics` | Kalendertermin „Woche planen“, sonntags 17 Uhr |
| `manifest.webmanifest`, `icon.png` | Name und Symbol für den Home-Bildschirm |

## 1. Online stellen

1. Auf GitHub ein öffentliches Repository `Nahrung` anlegen.
2. Alle Dateien über **Add file → Upload files** direkt ins Hauptverzeichnis laden und **Commit changes** drücken.
3. **Settings → Pages**: Branch `main`, Ordner `/ (root)`, **Save**.
4. Nach bis zu 10 Minuten läuft die App unter `https://alexanderljk.github.io/Nahrung/`.

Ohne Abschnitt 2 läuft sie ohne Anmeldung und speichert nur im Browser.

## 2. Anmeldung einschalten

1. Auf [console.firebase.google.com](https://console.firebase.google.com) ein Projekt anlegen. Der kostenlose Spark-Tarif reicht.
2. **Security → Authentication → Sign-in method**: **Email/Password** einschalten und speichern.
3. **Databases & Storage → Firestore → Create database**: Standort in der EU wählen, **Production mode**, die Datenbank-ID auf `(default)` lassen.
4. Dort im Reiter **Rules** alles durch den Inhalt von `firestore.rules` ersetzen und **Publish** drücken.
5. In den Projekteinstellungen unter **Meine Apps** eine Web-App anlegen, ohne Firebase Hosting. Aus `firebaseConfig` `apiKey` und `projectId` in `config.js` eintragen.
6. App neu laden und Konto erstellen.

`apiKey` und `projectId` dürfen öffentlich sein, sie benennen nur das Projekt. Die Daten schützen die Regeln aus Schritt 4. Einen Dienstkonto-Schlüssel (JSON mit `private_key`) nie hochladen.

## Gut zu wissen

- **Nach Änderungen** an einer Datei die Nummer hinter `?v=` in `index.html` erhöhen, sonst bleibt bei allen die alte Version. Wer die App offen hat, bekommt dann den Hinweis „Neue Version ist da“.
- **Nie „Test mode“** für Firestore wählen: Damit könnte jeder alle Daten lesen und ändern.
- **Passwort vergessen:** Den Link verschickt Firebase selbst, das neue Passwort legt man auf einer Seite von Firebase fest.
- **Andere Nutzer:** Sobald sich andere anmelden, verarbeitest du deren Daten, auch Gewicht. Dann brauchst du mindestens eine Datenschutzerklärung und wahrscheinlich ein Impressum.
- **Backups** aus der App nicht in dieses Repository laden. Zusätzlich merkt sich jedes Gerät täglich einen Stand, die letzten 7 lassen sich unter **Profil → Datensicherung** zurückholen.
- **Sicherheit:** `index.html` erlaubt nur eigenen Code und Verbindungen zu Firebase (Content-Security-Policy). Ein neuer externer Dienst muss dort eingetragen werden. Geladene Backups werden von Sonderzeichen befreit, aus denen Code werden könnte.
- **Haltbarkeit:** Die App rechnet im Kühlschrank mit höchstens 3 Tagen, bei Fisch mit 2 und bei Reis mit 1. Das sind Richtwerte, im Zweifel wegwerfen.
- **Ohne Internet:** Nach dem ersten Öffnen startet die App auch offline. Änderungen werden hochgeladen, sobald wieder Netz da ist.
- **Kalorienziel:** Der Plan passt Portionsgrößen und Snack an. Wer eine Größe selbst wählt, behält sie.
- **Kreatin:** Auf Wunsch hakt man es täglich ab. Füllt oder leert sich der Speicher gerade, schlägt die App wegen möglicher Wassereinlagerung vorerst kein neues Kalorienziel vor. Der Füllstand ist geschätzt.
- **Vorrat:** Abhaken zieht Zutaten ab. Was schnell weg oder schlecht ist, fragt die App nach ein paar Tagen vor dem Einkauf kurz ab.
- **Auswärts essen:** Im Wochenplaner antippen. Die App merkt sich Wochentag und Mahlzeit und plant dort nichts zum Kochen ein.
- **Fleisch einfrieren:** Rohes Fleisch zählt im Kühlschrank 2 Tage als frisch. Was später gebraucht wird, bekommt den Hinweis „gleich einfrieren“ und am Vorabend „auftauen“.
- **Mehrere Geräte:** Änderungen werden Feld für Feld zusammengeführt. Haben zwei Geräte dasselbe geändert, gilt die letzte Änderung.
- **Heute** zeigt nur, was gerade dran ist, der Rest liegt unter „Mehr“. Geplantes wird am nächsten Tag automatisch als gegessen eingetragen und lässt sich dort korrigieren. Abschaltbar im Profil.
- **Kochtage:** Flexibel (nur wie oft pro Woche, Termine lassen sich verschieben), feste Wochentage oder wie es kommt. Einkaufstage passend zum Kochen, fest oder nach Bedarf.
- **Woche planen:** Die App vergleicht viele mögliche Wochen und nimmt eine gute: wenig Kochtage, kurze Einkaufsliste, Vorhandenes zuerst, keine ähnlichen Gerichte am selben Tag. Einzelne Gerichte lassen sich festhalten, der Rest wird neu gemischt.
- **Noch Hunger?** Nach dem Abendessen zeigt „Heute“, was fertig ist oder schnell geht. Bis 4 Uhr zählt es noch für den Vortag.
- **Später essen:** Ist die Zeit für Frühstück oder Mittagessen vorbei, fragt „Heute“ nach, statt es abzuhaken. Bei „Noch nicht“ bleibt die Mahlzeit dran.
- **Kochmodus:** Ein Schritt nach dem anderen in großer Schrift, mit den Mengen für den ganzen Topf und Timern. Bei mehreren Töpfen berechnet die App die Reihenfolge. Wie viele Mahlzeiten es werden, lässt sich vor dem Start und am Ende ändern. Der Bildschirm bleibt an, und nach einem Absturz geht es am selben Schritt weiter. Die Einzelschritte stehen in `schritte.js`, eigene Rezepte werden aus ihrem Text zerlegt.
- **Angebrochenes:** Die App merkt sich, wann eine Packung angefangen wurde, und schlägt rechtzeitig ein Gericht dafür vor.
- **Gab es nicht:** Im Einkauf auf die drei Punkte tippen und Ersatz, ein anderes Gericht oder Weglassen wählen.
- **Mag ich nicht:** Unter „Profil“ Zutaten ausschließen, ganz oder nur roh. Nebenzutaten fallen in den Rezepten weg, sonst kommt das Gericht nicht mehr vor.
- **Monatsrückblick:** Unter „Verlauf“, in den ersten Tagen des Monats auch auf „Heute“.
- **Reste zuerst:** Fertige Portionen im Kühlschrank kommen automatisch auf die nächsten freien Mahlzeiten. Selbst Ausgesuchtes bleibt.
- **Bewerten:** „Gerne öfter“ verdoppelt die Häufigkeit im Plan, „Nicht mehr“ nimmt das Gericht heraus.
- **Ungefähr reicht:** Kalorien und Protein werden gerundet, Vorrat und Einkauf rechnen in Packungen.
- Nährwerte und Tagesziele sind Schätzungen und keine medizinische Beratung.
