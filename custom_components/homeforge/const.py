"""Konstanten von HomeForge."""

DOMAIN = "homeforge"
VERSION = "0.10.1"

# Bereich -> Name
MODULES = {
    "heating": "Heizraum",
    "heatpump": "Wärmepumpe",
    "laundry": "Waschraum",
    "water": "Entkalkungsanlage",
    "miner": "Antminer",
    "printer": "BambuLab 3D-Drucker",
    "nas": "UGREEN NAS",
    "knx": "KNX",
    "vacuum": "Saugroboter",
    "house": "Hausansicht",
}

ENERGY = ("pv", "house", "grid", "battery", "soc")
PLANT = ("outside", "flow", "buffer", "water")
