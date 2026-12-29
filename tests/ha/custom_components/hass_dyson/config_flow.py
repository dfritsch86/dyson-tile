"""Adds the pretend fans without asking anything."""

from homeassistant.config_entries import ConfigFlow


class PretendDysonFlow(ConfigFlow, domain="hass_dyson"):
    async def async_step_user(self, user_input=None):
        return self.async_create_entry(title="Pretend Dyson", data={})
