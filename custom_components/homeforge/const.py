"""Konstanten von HomeForge."""

DOMAIN = "homeforge"
VERSION = "0.3.0"

# Bereich -> (Name, Suchmuster für Vorschläge)
MODULES = {
    "heating": ("Heizraum", r"heiz|puffer|vorlauf|ruecklauf|rücklauf|warmwasser|kessel|boiler|heat"),
    "heatpump": ("Wärmepumpe", r"w(ae|ä)rmepumpe|heat.?pump|ochsner|vitocal|luxtronik"),
    "laundry": ("Waschraum", r"wasch|trockner|sp(ue|ü)l|washer|dryer|dishwash"),
    "water": ("Wasser", r"entkalk|enth(ae|ä)rt|wasser(zaehler|zähler|verbrauch)|softener"),
    "miner": ("Miner", r"miner|hash_?rate"),
    "printer": ("3D-Drucker", r"printer|drucker|nozzle|d(ue|ü)se|bambu|octoprint|prusa"),
    "nas": ("NAS", r"\bnas\b|nas_|diskstation|synology|ugreen|qnap"),
    "knx": ("KNX", None),
    "vacuum": ("Saugroboter", r"^vacuum\.|saugroboter"),
    "house": ("Hausansicht", r"^(person|weather)\."),
}

ENERGY = ("pv", "house", "grid", "battery", "soc")
