"""HomeForge: liefert die Dashboard-Strategie an die Oberfläche aus."""
from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

URL = "/homeforge/homeforge.js"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if not hass.data.get("homeforge"):
        path = Path(__file__).parent / "frontend" / "homeforge.js"
        await hass.http.async_register_static_paths([StaticPathConfig(URL, str(path), False)])
        add_extra_js_url(hass, f"{URL}?v=0.2.0")
        hass.data["homeforge"] = True
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return True
