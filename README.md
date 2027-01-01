# HomeForge

**Dein Home-Assistant-Dashboard zum Zusammenklicken.** Du wählst, was du hast, und HomeForge baut daraus die Seiten. Ohne YAML-Programmierung, mit deinen Räumen und Geräten.

> Testversion 0.5. Bitte erst ausprobieren, bevor du dich im Alltag darauf verlässt. Rückmeldungen sind willkommen.

## So sieht es aus
*Die Raumansicht zeigt Beispieldaten. Energiefluss, Heizraum und die Hausbilder stammen aus meinem eigenen Home Assistant und sind von Hand gebaut: HomeForge erzeugt sie so nicht automatisch.*

**Räume**
![Raumkacheln mit Licht, Rollläden und Temperatur](docs/raeume.jpg)

**Energiefluss**
![Energiefluss zwischen PV, Netz, Akku und Haus](docs/energie.jpg)

**Heizung**
![Heizraum mit Wärmepumpe, Speichern und Akku](docs/heizung.jpg)

**Weitere Dashboards aus meinem Zuhause** (von Hand gebaut, nicht Teil von HomeForge)

| Wohnung | 3D-Haus |
|---|---|
| ![Raumkacheln mit Licht und Rollläden](docs/wohnung.jpg) | ![3D-Modell des Hauses mit Stockwerken](docs/haus3d.jpg) |

| Waschraum | 3D-Drucker | Entkalkung |
|---|---|---|
| ![Waschmaschinen und Trockner](docs/waschraum.jpg) | ![3D-Drucker mit Stromverbrauch pro Druck](docs/drucker.jpg) | ![Entkalkungsanlage](docs/entkalkung.jpg) |

**Wärmepumpe: Warmwasser steuern** (am Handy)

<img src="docs/waermepumpe.jpg" width="360" alt="Steuerung für Warmwasser mit Speicher, Solltemperaturen und Betriebsart">

**Das 3D-Haus: auseinandergezogen und Stockwerk für Stockwerk**

| Auseinandergezogen | Dachgeschoss | Obergeschoss |
|---|---|---|
| ![Alle Stockwerke übereinander](docs/haus3d-offen.jpg) | ![Dachgeschoss mit Bedienfeld](docs/haus3d-dg.jpg) | ![Obergeschoss mit Raumtemperaturen](docs/haus3d-og.jpg) |

| Erdgeschoss | Keller |
|---|---|
| ![Erdgeschoss mit Räumen](docs/haus3d-eg.jpg) | ![Keller mit Räumen](docs/haus3d-kg.jpg) |

**Das Haus im Wechsel der Jahreszeiten**
![Hausbild in Frühling, Sommer, Herbst, Winter, Weihnachten und Silvester](docs/jahreszeiten.jpg)

## Was er kann
- **Raumkacheln** je Etage: Licht mit Helligkeit, Rollläden, Heizung, Lüfter, Temperatur
- **Energiefluss**: PV, Netz, Akku und Haus mit bewegten Linien
- **Automationen bauen**: in einem Satz beschreiben oder zusammenklicken, vor dem Speichern prüfen. Mit einer in Home Assistant eingerichteten KI („AI Task“, zum Beispiel Google Gemini) auch ganz freie Sätze; Gerätenamen und Wunsch gehen dann an diesen Anbieter
- **Weitere Seiten**, nur wenn ausgewählt: Heizraum, Wärmepumpe, Waschraum, Entkalkungsanlage, Antminer, BambuLab 3D-Drucker, UGREEN NAS, KNX, Saugroboter, Hausansicht mit eigenem Foto oder 3D-Modell
- **Heizungsregelung** auf der Wärmepumpen-Seite: Raum-Soll, Warmwasser-Soll, Betriebsart, immer mit Rückfrage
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
3. **Welche Geräte?** Vorschläge sind vorausgefüllt. Für die Hausansicht lädst du Foto oder 3D-Modell direkt dort hoch.

Danach steht **HomeForge** in der Seitenleiste. Falls nicht: Seite neu laden bzw. App schließen und öffnen. Dateien bearbeiten oder YAML schreiben musst du nicht.

**Später etwas ändern:** Einstellungen → Geräte & Dienste → HomeForge → **Konfigurieren**.

## Bedienen und anpassen
- **Oben:** Räume, Energie, Technik und Haus, darunter die Etagen bzw. Geräteseiten.
- **Alles aus / Auf / Zu** je Etage. Welche Geräte dazugehören, wählst du unter „▦ Anpassen“ → „Auswahl“. Schalter sind erst nach dem Anhaken dabei.
- **Anlagenbild:** Vier Temperatursensoren im Konfigurator wählen (Außen, Vorlauf, Puffer, Warmwasser).
- **Gerätedetails:** auf den Namen tippen.
- **▦ Anpassen** (unten rechts, nur Administratoren):
  - „✥ ziehen“ verschiebt eine Kachel, „Breite − / +“ ändert die Breite.
  - „+ Kachel“ legt eine neue an, „Überschrift / Symbol“ ändert Titel, Symbol und Farbe.
  - „Flächen + / −“ fügt Schaltflächen hinzu (Filter nach Raum, Gerät, Funktion), benennt sie um oder löscht sie.
  - „Löschen“ fragt vorher nach.
  - „✓ Fertig“ speichert.
- **Szenen:** „✎ Anpassen“ in der Szenen-Kachel. Zur Auswahl stehen Lichter, Schalter, Rollläden, Heizungen und Lüfter, die in den Kacheln liegen.
- **Bestätigen:** Erscheint „Sicher?“, tippe ein zweites Mal. Auf den Geräteseiten ist das immer so, in den Räumen nur, wenn du es eingeschaltet hast. Lichter, Rollläden, Helligkeit und Stopp reagieren immer sofort.

Anpassungen gelten für alle Benutzer. Wenn du eine Seite einmal angepasst hast, erscheinen neue Geräte dort nicht mehr automatisch. Füge sie über „Flächen + / −“ hinzu oder wähle „Standard“, das deine Kachel-Anpassungen verwirft.

## Dein Haus in 3D

**Farben aus deinen Fotos:** Beim Stockwerk auf „🎨 Oberflächen aus Foto“ tippen, im Modell eine Fläche wählen und dann im Foto die passende Stelle antippen. Das geht als Farbe oder als Muster (z. B. Holzboden). Das Foto bleibt in deinem Browser. Ist dein Modell aus einer älteren Version, lade die Scan-ZIP neu hoch, damit jede Wand und jedes Möbelstück einzeln wählbar ist.
1. Fotografiere dein Haus von mehreren Seiten. Hausnummer, Kennzeichen und Personen bitte nicht mit aufnehmen.
2. Gib die Fotos in Claude und schreibe zum Beispiel: „Erstelle aus diesen Fotos ein einfaches 3D-Modell meines Hauses als .glb-Datei.“ Ein paar Maße (Breite, Tiefe, Höhe) helfen.
3. Lade die .glb-Datei im Konfigurator bei „Hausansicht“ hoch.

Hast du einen Raumscan (RoomPlan-App mit ZIP-Export), lade die ZIP einfach direkt hoch, auch je Stockwerk unter ⚙ Einstellungen. HomeForge wandelt sie selbst um.

Das Modell ist eine Annäherung, kein Aufmaß. Zum Anzeigen wird der Betrachter „model-viewer“ aus dem Internet (cdn.jsdelivr.net) geladen. Foto und Modell sind unter ihrem langen Zufallsnamen ohne Anmeldung abrufbar.

## Heizungsregelung
Wähle bei „Wärmepumpe“ die Regler aus (Zahl, Auswahl, Thermostat oder Warmwasser). Vorbild ist die Regelung einer Ochsner-Wärmepumpe. Andere Anlagen gehen, wenn Home Assistant solche Regler anbietet. Ändere nur Werte, deren Wirkung du kennst. Sicherheitsfunktionen wie den Legionellenschutz besser nicht auswählen.

## Problem melden
Oben rechts in HomeForge auf **❓ Problem melden** tippen (GitHub-Konto nötig). Meldungen sind öffentlich: keine Adressen, Passwörter oder Token hineinschreiben.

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
Türöffner und Zeitprogramme der Heizung.
