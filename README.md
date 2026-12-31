# HomeForge

**Dein Home-Assistant-Dashboard zum Zusammenklicken.** Du wählst, was du hast, und HomeForge baut daraus die Seiten. Ohne YAML-Programmierung, mit deinen Räumen und Geräten.

> Testversion 0.3. Bitte erst ausprobieren, bevor du dich im Alltag darauf verlässt. Rückmeldungen sind willkommen.

## Was er kann
- **Raumkacheln** je Etage: Licht mit Helligkeit, Rollläden, Heizung, Lüfter, Temperatur
- **Energiefluss**: PV, Netz, Akku und Haus mit bewegten Linien
- **Weitere Seiten**, nur wenn ausgewählt: Heizraum, Wärmepumpe, Waschraum, Wasser, Miner, 3D-Drucker, NAS, KNX, Saugroboter, Hausansicht mit eigenem Foto
- **Selbst anpassen**: Kacheln verschieben, anlegen, umbenennen, löschen
- **Szenen** auf den Raumseiten
- **Leistung pro Kachel**, wenn passende Sensoren vorhanden sind

## Voraussetzungen
- Eine aktuelle Home-Assistant-Version
- Geräte, die **Bereichen** (Räumen) zugeordnet sind: Einstellungen → Bereiche, Labels & Zonen. Etagen dort ebenfalls anlegen.
- Ein Administrator-Konto
- Für die Installation über den Marktplatz: HACS

## Einrichtung

### 1. Installieren
**Über HACS:** HACS → ⋮ → Benutzerdefinierte Repositories → `https://github.com/niklask13/HomeForge` eintragen, Typ **Integration** → herunterladen.

**Von Hand:** den Ordner `custom_components/homeforge` nach `/config/custom_components/` kopieren.

Danach Home Assistant **neu starten**.

### 2. Einrichten
Einstellungen → Geräte & Dienste → **Integration hinzufügen** → „HomeForge“. Der Konfigurator führt dich durch:

1. **Was willst du haben?** Raumkacheln, Energiefluss, Heizraum, Waschraum usw. anhaken.
2. **Welche Räume?** Außerdem: Schalter anzeigen, vor Änderungen bestätigen, Geräte ausblenden.
3. **Welche Geräte?** Vorschläge sind vorausgefüllt. Für die Hausansicht lädst du dein Foto direkt dort hoch.

Danach steht **HomeForge** in der Seitenleiste. Falls nicht: Seite neu laden bzw. App schließen und öffnen. Dateien bearbeiten oder YAML schreiben musst du nicht.

**Später etwas ändern:** Einstellungen → Geräte & Dienste → HomeForge → **Konfigurieren**.

## Bedienen und anpassen
- **Gerätedetails:** auf den Namen tippen.
- **▦ Anpassen** (unten rechts, nur Administratoren):
  - „✥ ziehen“ verschiebt eine Kachel, „Breite − / +“ ändert die Breite.
  - „+ Kachel“ legt eine neue an, „Überschrift / Symbol“ ändert Titel, Symbol und Farbe.
  - „Flächen + / −“ fügt Schaltflächen hinzu (Filter nach Raum, Gerät, Funktion), benennt sie um oder löscht sie.
  - „Löschen“ fragt vorher nach.
  - „✓ Fertig“ speichert.
- **Szenen:** „✎ Anpassen“ in der Szenen-Kachel. Zur Auswahl stehen Lichter, Schalter, Rollläden, Heizungen und Lüfter, die in den Kacheln liegen.
- **Bestätigen:** Erscheint „Sicher?“, tippe ein zweites Mal. Auf den Geräteseiten ist das immer so, in den Räumen nur, wenn du es eingeschaltet hast. Helligkeit und Stopp reagieren sofort.

Anpassungen gelten für alle Benutzer. Wenn du eine Seite einmal angepasst hast, erscheinen neue Geräte dort nicht mehr automatisch. Füge sie über „Flächen + / −“ hinzu oder wähle „Standard“, das deine Kachel-Anpassungen verwirft.

## Benachrichtigungen (optional)
Zwei Vorlagen werden automatisch mitinstalliert: **Gerät fertig** und **Fenster offen**. Unter Einstellungen → Automationen & Szenen → Blueprints antippen, Sensor und Handy wählen, speichern. Dafür brauchst du die Home-Assistant-App auf dem Handy.

## Wenn etwas nicht klappt
| Problem | Lösung |
|---|---|
| HomeForge fehlt in der Seitenleiste | Nach dem Download neu gestartet und die Integration hinzugefügt? Browser mit Strg + F5 neu laden, die App komplett schließen. |
| Ein Raum fehlt | Dem Raum sind keine passenden Geräte zugeordnet. |
| Ein Schalter fehlt | „Auch Schalter anzeigen“ einschalten oder über „Flächen + / −“ hinzufügen. |
| Speichern geht nicht | Nur Administratoren dürfen anpassen. |

## Entfernen
Die Integration unter Geräte & Dienste entfernen, den Download in HACS löschen und neu starten.

## Noch nicht enthalten
3D-Hausmodell, Türöffner und Heizungsregelungen.
