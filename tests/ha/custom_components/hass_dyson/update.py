"""Pretend firmware."""

from homeassistant.components.update import UpdateEntity

from .entity import PretendEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendUpdate(home, name, "firmware_update") for name in home.fans)


class PretendUpdate(PretendEntity, UpdateEntity):
    platform_name = "update"
    _attr_installed_version = "1.0"

    @property
    def latest_version(self):
        return self.fan.get("firmware", "1.0")
