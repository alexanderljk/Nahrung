# Nahrung

Essensplaner als Web-App: Rezepte entdecken, Woche planen, Einkaufsliste mit Vorrat, Kalorien, Protein und Gewicht. Reines HTML und JavaScript, kein Build nötig.

| Datei | Wofür |
|---|---|
| `index.html` | die App |
| `rezepte.js` | Zutaten und Rezeptkatalog, hier kannst du Rezepte ergänzen |
| `config.js` | Verbindung zu Supabase für die Anmeldung |
| `setup.sql` | legt die Datenbank in Supabase an |
| `manifest.webmanifest`, `icon.png` | Name und Symbol für den Home-Bildschirm |

## 1. Online stellen

1. Auf GitHub ein öffentliches Repository `Nahrung` anlegen.
2. Alle Dateien über **Add file → Upload files** direkt ins Hauptverzeichnis laden und **Commit changes** drücken.
3. **Settings → Pages**: Branch `main`, Ordner `/ (root)`, **Save**.
4. Nach bis zu 10 Minuten läuft die App unter `https://alexanderljk.github.io/Nahrung/`.

Ohne Abschnitt 2 läuft sie ohne Anmeldung und speichert nur im Browser.

## 2. Anmeldung einschalten

1. Auf [supabase.com](https://supabase.com) ein kostenloses Projekt anlegen, Region in der EU wählen.
2. **SQL Editor**: Inhalt von `setup.sql` einfügen, **Run**.
3. **Authentication → URL Configuration**: Bei **Site URL** und **Redirect URLs** die Adresse deiner App eintragen.
4. **Settings → API Keys**: den Publishable Key kopieren, dazu die Project URL. Beides in `config.js` eintragen und committen.
5. App neu laden und Konto erstellen.

Der Publishable Key darf öffentlich sein, die Regeln in `setup.sql` sorgen dafür, dass jedes Konto nur die eigenen Daten sieht. Den `secret`- oder `service_role`-Key nie hochladen.

## Gut zu wissen

- **E-Mails:** Der eingebaute Mailversand von Supabase erreicht nur Mitglieder deines Supabase-Teams und verschickt höchstens 2 Mails pro Stunde. Dein eigenes Konto klappt, wenn du dieselbe E-Mail wie bei Supabase nimmst. Für andere Leute brauchst du einen eigenen SMTP-Anbieter.
- **Nur für dich:** Nach deiner Registrierung kannst du unter **Authentication** neue Registrierungen ausschalten.
- **Pause:** Kostenlose Projekte werden nach etwa einer Woche ohne Nutzung pausiert und lassen sich im Dashboard wieder starten.
- **Andere Nutzer:** Sobald sich andere anmelden, verarbeitest du deren Daten, auch Gewicht. Dann brauchst du mindestens eine Datenschutzerklärung und wahrscheinlich ein Impressum.
- **Backups** aus der App nicht in dieses Repository laden.
- Nährwerte und Tagesziele sind Schätzungen und keine medizinische Beratung.
