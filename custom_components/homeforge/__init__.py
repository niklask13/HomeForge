"""HomeForge: eigenes Seitenleisten-Dashboard aus den Räumen und Geräten."""

from pathlib import Path
import shutil

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .config_flow import _store_file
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


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/house_model", vol.Optional("file_id"): str, vol.Optional("floor"): bool}
)
@websocket_api.require_admin
@websocket_api.async_response
async def _ws_house_model(hass: HomeAssistant, connection, msg) -> None:
    """Speichert (mit file_id) oder entfernt ein 3D-Modell aus den Einstellungen.

    Mit floor wird nur die Datei abgelegt und ihre Adresse zurückgegeben.
    """
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    options = dict(entry.options)
    if "file_id" in msg:
        try:
            address = await hass.async_add_executor_job(
                _store_file, hass, msg["file_id"], (".glb",)
            )
        except ValueError:
            address = None
        if not address:
            connection.send_error(msg["id"], "model_type", "Bitte eine .glb-Datei oder die ZIP aus der Scan-App wählen.")
            return
        if msg.get("floor"):
            connection.send_result(msg["id"], {"url": address})
            return
        options["house"] = True
        options["house_model"] = address
    else:
        options.pop("house_model", None)
    connection.send_result(msg["id"])
    hass.config_entries.async_update_entry(entry, options=options)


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
        websocket_api.async_register_command(hass, _ws_house_model)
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
