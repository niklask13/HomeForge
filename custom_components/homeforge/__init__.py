"""HomeForge: eigenes Seitenleisten-Dashboard aus den Räumen und Geräten."""

from pathlib import Path
import shutil

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import DOMAIN, VERSION

BASE = "/homeforge_static"


def _prepare(source: Path, images: Path, blueprints: Path) -> None:
    """Legt Bildordner an und kopiert die Vorlagen, ohne Vorhandenes zu überschreiben."""
    images.mkdir(parents=True, exist_ok=True)
    blueprints.mkdir(parents=True, exist_ok=True)
    for file in source.glob("*.yaml"):
        target = blueprints / file.name
        if not target.exists():
            shutil.copyfile(file, target)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    here = Path(__file__).parent
    images = Path(hass.config.path(DOMAIN))
    await hass.async_add_executor_job(
        _prepare,
        here / "blueprints",
        images,
        Path(hass.config.path("blueprints", "automation", DOMAIN)),
    )
    if not hass.data.get(DOMAIN):
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(f"{BASE}/app", str(here / "frontend"), False),
                StaticPathConfig(f"{BASE}/images", str(images), False),
            ]
        )
        hass.data[DOMAIN] = True

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=DOMAIN,
        webcomponent_name="homeforge-panel",
        module_url=f"{BASE}/app/homeforge.js?v={VERSION}",
        sidebar_title="HomeForge",
        sidebar_icon="mdi:anvil",
        config=dict(entry.options),
        require_admin=False,
    )
    entry.async_on_unload(entry.add_update_listener(_reload))
    return True


async def _reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    frontend.async_remove_panel(hass, DOMAIN)
    return True
