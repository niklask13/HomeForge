# HomeForge

**Dein Home-Assistant-Dashboard zum Zusammenklicken.** Du wählst, was du hast, und HomeForge baut daraus die Seiten. Ohne YAML-Programmierung, mit deinen Räumen und Geräten.

> Testversion 0.2. Bitte erst ausprobieren, bevor du dich im Alltag darauf verlässt. Rückmeldungen sind willkommen.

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

### 2. Integration hinzufügen
Einstellungen → Geräte & Dienste → **Integration hinzufügen** → „HomeForge“ → bestätigen. Anschließend die Seite im Browser neu laden.

### 3. Dashboard anlegen
Einstellungen → Dashboards → Dashboard hinzufügen → **HomeForge**.

Wird es dort nicht angezeigt: ein leeres Dashboard anlegen, öffnen → Bearbeiten → ⋮ → Raw-Konfigurationseditor, alles ersetzen durch:

```yaml
strategy:
  type: custom:homeforge
```

### 4. Auswählen, was du hast
Dashboard öffnen → Bearbeiten. Schalte die gewünschten Bereiche ein:

| Auswahl | Was du einstellst |
|---|---|
| Raumkacheln | Welche Räume, ob Schalter erscheinen, ob Änderungen bestätigt werden, Geräte zum Ausblenden |
| Energiefluss | Sensoren für PV, Haus, Netz, Batterie, Akkustand; Farbe |
| Heizraum, Waschraum usw. | Die Geräte der Seite (es wird ein Vorschlag vorausgefüllt, bitte prüfen) |
| Hausansicht | Geräte und die Adresse deines Fotos, z. B. `/local/haus.jpg` (Foto vorher nach `/config/www/` kopieren) |

Beim Energiefluss gilt: **Netz positiv = Bezug**, **Batterie positiv = Laden**.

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
1. Die Dateien aus `blueprints/` nach `/config/blueprints/automation/homeforge/` kopieren.
2. Einstellungen → Automationen & Szenen → Blueprints.
3. **Gerät fertig**: Leistungssensor, Schwelle und Handy wählen.
4. **Fenster offen**: Kontakt, Wartezeit und Handy wählen.

Dafür wird die Home-Assistant-App auf dem Handy benötigt.

## Wenn etwas nicht klappt
| Problem | Lösung |
|---|---|
| „HomeForge“ fehlt oder das Dashboard zeigt einen Fehler | Nach der Installation neu gestartet und die Integration hinzugefügt? Browser mit Strg + F5 neu laden, in der App App komplett schließen. |
| Ein Raum fehlt | Dem Raum sind keine passenden Geräte zugeordnet. |
| Ein Schalter fehlt | „Auch Schalter anzeigen“ einschalten oder über „Flächen + / −“ hinzufügen. |
| Speichern geht nicht | Nur Administratoren dürfen anpassen. |

## Entfernen
Das Dashboard löschen, die Integration unter Geräte & Dienste entfernen, den Download in HACS (oder den Ordner) löschen und neu starten.

## Noch nicht enthalten
3D-Hausmodell, Türöffner und Heizungsregelungen.
