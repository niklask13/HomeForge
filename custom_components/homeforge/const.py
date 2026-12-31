"""Konstanten von HomeForge."""

DOMAIN = "homeforge"
VERSION = "0.4.1"

# Bereich -> Name
MODULES = {
    "heating": "Heizraum",
    "heatpump": "Wärmepumpe",
    "laundry": "Waschraum",
    "water": "Wasser",
    "miner": "Miner",
    "printer": "3D-Drucker",
    "nas": "NAS",
    "knx": "KNX",
    "vacuum": "Saugroboter",
    "house": "Hausansicht",
}

ENERGY = ("pv", "house", "grid", "battery", "soc")
