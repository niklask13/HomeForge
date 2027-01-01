"""Startkonfigurator von HomeForge (Einrichten und später ändern)."""

from pathlib import Path
import shutil

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.components.file_upload import process_uploaded_file
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import selector

from .const import DOMAIN, ENERGY, MODULES, PLANT
from .scan import zip_to_glb
from .suggest import LIMIT, fits

IMAGE_TYPES = (".jpg", ".jpeg", ".png", ".webp")


def _suggest(hass: HomeAssistant, module: str) -> list[str]:
    """Schlägt passende Geräte für einen Bereich vor."""
    registry = er.async_get(hass)
    hits = []
    for state in hass.states.async_all():
        entry = registry.async_get(state.entity_id)
        if entry and (entry.hidden_by or entry.entity_category):
            continue
        if fits(module, state.entity_id, state.name, entry.platform if entry else None):
            hits.append(state.entity_id)
    return hits[:24] if module == "heatpump" else hits[:LIMIT]


CONTROL_DOMAINS = ["number", "input_number", "select", "input_select", "climate", "water_heater"]


def _store_file(hass: HomeAssistant, file_id: str, types: tuple[str, ...]) -> str | None:
    """Speichert die hochgeladene Datei und gibt ihre Adresse zurück."""
    with process_uploaded_file(hass, file_id) as path:
        suffix = path.suffix.lower()
        # ZIP aus der Scan-App wird überall angenommen, wo ein 3D-Modell erlaubt ist
        model = None
        if suffix == ".zip" and ".glb" in types:
            model = zip_to_glb(path)
            if model is None:
                return None
            suffix = ".glb"
        elif suffix not in types:
            return None
        folder = Path(hass.config.path(DOMAIN))
        folder.mkdir(exist_ok=True)
        name = f"haus-{file_id}{suffix}"
        if model is None:
            shutil.copyfile(path, folder / name)
        else:
            (folder / name).write_bytes(model)
    return f"/homeforge_static/images/{name}"


class _Wizard:
    """Die gemeinsamen Schritte für Einrichten und Ändern."""

    data: dict

    def _schema(self, fields: dict) -> vol.Schema:
        schema = {}
        for key, (field, default) in fields.items():
            value = self.data.get(key, default)
            extra = {} if value is None else {"description": {"suggested_value": value}}
            schema[vol.Optional(key, **extra)] = field
        return vol.Schema(schema)

    async def _start(self, step_id: str, user_input):
        if user_input is not None:
            self.data.update(user_input)
            if self.data.get("rooms"):
                return await self.async_step_rooms()
            return await self.async_step_devices()
        areas = [area.id for area in ar.async_get(self.hass).async_list_areas()]
        fields = {
            "rooms": (selector.BooleanSelector(), bool(areas)),
            "energy": (selector.BooleanSelector(), False),
        }
        for key in MODULES:
            fields[key] = (selector.BooleanSelector(), False)
        return self.async_show_form(step_id=step_id, data_schema=self._schema(fields))

    async def async_step_rooms(self, user_input=None):
        if user_input is not None:
            for key in ("areas", "hide"):
                self.data[key] = user_input.get(key, [])
            self.data.update(user_input)
            return await self.async_step_devices()
        areas = [area.id for area in ar.async_get(self.hass).async_list_areas()]
        fields = {
            "areas": (selector.AreaSelector(selector.AreaSelectorConfig(multiple=True)), areas),
            "switches": (selector.BooleanSelector(), False),
            "confirm": (selector.BooleanSelector(), False),
            "hide": (selector.EntitySelector(selector.EntitySelectorConfig(multiple=True)), None),
        }
        return self.async_show_form(step_id="rooms", data_schema=self._schema(fields))

    async def async_step_devices(self, user_input=None):
        errors = {}
        energy = self.data.get("energy")
        modules = [key for key in MODULES if self.data.get(key)]
        if user_input is not None:
            uploads = (
                ("house_upload", "house_image", IMAGE_TYPES, "image_type"),
                ("house_model_upload", "house_model", (".glb",), "model_type"),
            )
            files = {field: user_input.pop(field, None) for field, *_ in uploads}
            if user_input.pop("house_clear", False):
                self.data.pop("house_image", None)
                self.data.pop("house_model", None)
            if "heating" in modules or "heatpump" in modules:
                for key in PLANT:
                    self.data.pop(f"plant_{key}", None)
            if energy:
                for key in ENERGY:
                    self.data.pop(f"energy_{key}", None)
                self.data.pop("flowcolor", None)
            for key in modules:
                self.data[f"{key}_entities"] = []
            if "heatpump" in modules:
                self.data["heatpump_control"] = []
            self.data.update(user_input)
            for field, target, types, error in uploads:
                if files[field]:
                    address = await self.hass.async_add_executor_job(
                        _store_file, self.hass, files[field], types
                    )
                    if address:
                        self.data[target] = address
                    else:
                        errors["base"] = error
            if not errors:
                return self._finish()

        fields = {}
        if energy:
            for key in ENERGY:
                config = selector.EntitySelectorConfig(domain="sensor")
                fields[f"energy_{key}"] = (selector.EntitySelector(config), None)
            fields["grid_invert"] = (selector.BooleanSelector(), False)
            fields["flowcolor"] = (selector.ColorRGBSelector(), [255, 200, 61])
        if "heating" in modules or "heatpump" in modules:
            for key in PLANT:
                config = selector.EntitySelectorConfig(domain="sensor")
                fields[f"plant_{key}"] = (selector.EntitySelector(config), None)
        if "heatpump" in modules:
            config = selector.EntitySelectorConfig(multiple=True, domain=CONTROL_DOMAINS)
            suggested = [e for e in _suggest(self.hass, "heatpump") if e.split(".")[0] in CONTROL_DOMAINS]
            fields["heatpump_control"] = (selector.EntitySelector(config), suggested)
        for key in modules:
            config = selector.EntitySelectorConfig(multiple=True)
            fields[f"{key}_entities"] = (selector.EntitySelector(config), _suggest(self.hass, key))
        if self.data.get("house"):
            config = selector.FileSelectorConfig(accept="image/*")
            fields["house_upload"] = (selector.FileSelector(config), None)
            config = selector.FileSelectorConfig(accept=".glb,.zip")
            fields["house_model_upload"] = (selector.FileSelector(config), None)
            if self.data.get("house_image") or self.data.get("house_model"):
                fields["house_clear"] = (selector.BooleanSelector(), False)
        if not fields:
            return self._finish()
        return self.async_show_form(step_id="devices", data_schema=self._schema(fields), errors=errors)


class HomeForgeFlow(_Wizard, config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    def __init__(self) -> None:
        self.data = {}

    async def async_step_user(self, user_input=None):
        return await self._start("user", user_input)

    def _finish(self):
        return self.async_create_entry(title="HomeForge", data={}, options=self.data)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return HomeForgeOptionsFlow()


class HomeForgeOptionsFlow(_Wizard, config_entries.OptionsFlow):
    def __init__(self) -> None:
        self.data = None

    async def async_step_init(self, user_input=None):
        if self.data is None:
            self.data = dict(self.config_entry.options)
        return await self._start("init", user_input)

    def _finish(self):
        return self.async_create_entry(data=self.data)
