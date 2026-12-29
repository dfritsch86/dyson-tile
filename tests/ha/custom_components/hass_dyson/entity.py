"""What all pretend entities share."""

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from . import DOMAIN, UPDATED


class PretendEntity:
    _attr_has_entity_name = True
    _attr_should_poll = False
    platform_name = None

    def __init__(self, home, fan, key):
        self.home = home
        self.fan = home.fans[fan]
        self.key = key
        self._attr_translation_key = key
        self._attr_unique_id = f"{fan}_{key}"
        self.entity_id = f"{self.platform_name}.{fan}" + ("" if key.startswith("dyson_") else f"_{key}")
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, fan)}, name=self.fan["name"], manufacturer="Pretend")
        if key.startswith("dyson_"):
            self._attr_name = None

    @property
    def values(self):
        return self.fan[self.platform_name]

    @property
    def available(self):
        return self.fan["available"]

    def set(self, value):
        self.values[self.key] = value
        self.home.updated()

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, UPDATED, self.async_write_ha_state))


def entities(entry, async_add_entities, entity):
    """One for each key that a fan has for this platform."""
    home = entry.runtime_data
    async_add_entities(entity(home, name, key) for name, fan in home.fans.items() for key in fan.get(entity.platform_name, {}))
