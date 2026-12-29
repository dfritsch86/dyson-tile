"""Pretend problems."""

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity

from . import FAULTS
from .entity import PretendEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendProblem(home, name, key) for name in home.fans for key in ("filter_replacement", *(f"fault_{code}" for code in FAULTS)))


class PretendProblem(PretendEntity, BinarySensorEntity):
    platform_name = "binary_sensor"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    @property
    def is_on(self):
        return self.key in self.fan["problems"]
