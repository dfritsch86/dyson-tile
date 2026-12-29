"""Pretend switches."""

from homeassistant.components.switch import SwitchEntity

from .entity import PretendEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendSwitch)


class PretendSwitch(PretendEntity, SwitchEntity):
    platform_name = "switch"

    @property
    def is_on(self):
        return self.values[self.key]

    async def async_turn_on(self, **kwargs):
        self.set(True)

    async def async_turn_off(self, **kwargs):
        self.set(False)
