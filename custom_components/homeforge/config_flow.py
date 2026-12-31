from homeassistant import config_entries


class HomeForgeFlow(config_entries.ConfigFlow, domain="homeforge"):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if user_input is None:
            return self.async_show_form(step_id="user")
        return self.async_create_entry(title="HomeForge", data={})
