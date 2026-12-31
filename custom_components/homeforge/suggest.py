"""Welche Geräte im Konfigurator vorgeschlagen werden (ohne Home-Assistant-Abhängigkeiten)."""

import re

LIMIT = 12
_WERTE = {"sensor", "binary_sensor", "switch"}

# Bereich -> (Domains, Suchmuster, muss zusätzlich passen, Ausschluss, Integrationen)
RULES = {
    "heating": ({"sensor", "number", "select", "climate", "water_heater", "switch"},
                r"heiz|puffer|vorlauf|r(ue|ü)cklauf|warmwasser|kessel|boiler", None,
                r"back ?ofen|oven|kochfeld|hob|preheat|heat.?up|miner|drucker|printer", ()),
    "heatpump": ({"sensor", "binary_sensor", "number", "select", "climate", "water_heater"},
                 r"w(ae|ä)rmepumpe|heat.?pump|ochsner|vitocal|luxtronik|(^|[._ ])wp[_ ]", None, None, ()),
    "laundry": (_WERTE, r"wasch|trockner|sp(ue|ü)l|washer|dryer|dishwash",
                r"^switch\.|status|state|zustand|program|remaining|restzeit|finish|fertig|leistung|power|door|t(ue|ü)r",
                r"software|download|maintenance|wartung|self.?clean|connected.?dry|cool.?down|reinig", ()),
    "water": ({"sensor", "binary_sensor"},
              r"entkalk|enth(ae|ä)rt|softliq|softener|wasser.?(z(ae|ä)hler|verbrauch)|salz", None, None, ()),
    "miner": (_WERTE, r"miner|hash.?rate", None, None, ()),
    "printer": (_WERTE, r"printer|drucker|bambu|octoprint|prusa",
                r"^switch\.|status|stage|fortschritt|progress|remaining|rest|temperatur|temperature|leistung|power",
                r"ziel|target|links|rechts|left|right", ("bambu_lab", "octoprint", "prusalink", "moonraker")),
    "nas": (_WERTE, r"(^|[._ ])nas([._ ]|$)|diskstation|synology|ugreen|qnap",
            r"temperatur|temperature|usage|auslastung|used|belegt|free|frei|status|volume|disk",
            r"model|serial|owner|manufacturer|speed|cores|threads|message|code|type|version|boot|runtime|size", ()),
    "knx": ({"light", "cover", "climate", "switch", "sensor"}, None, None, None, ("knx",)),
    "vacuum": ({"vacuum"}, r"^vacuum\.", None, None, ()),
    "house": ({"person", "weather"}, r"^(person|weather)\.", None, None, ()),
}


def fits(module: str, entity_id: str, name: str, platform: str | None) -> bool:
    domains, pattern, need, deny, platforms = RULES[module]
    if entity_id.split(".")[0] not in domains:
        return False
    text = (entity_id, name)

    def hit(regex: str) -> bool:
        return any(re.search(regex, part, re.I) for part in text)

    if not (platform in platforms or (pattern is not None and hit(pattern))):
        return False
    if need is not None and not hit(need):
        return False
    return deny is None or not hit(deny)
