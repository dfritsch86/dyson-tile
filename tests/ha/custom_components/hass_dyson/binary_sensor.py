"""Pretend problems."""

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity

from . import FAULTS
from .entity import PretendEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendProblem(home, name, key) for name in home.fans for key in ("filter_replacement", "product_error", *(f"fault_{code}" for code in FAULTS)))


class PretendProblem(PretendEntity, BinarySensorEntity):
    platform_name = "binary_sensor"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, home, fan, key):
        super().__init__(home, fan, key)
        # As in the real integration, these two have only a code.
        if key in ("fault_cldu", "fault_etwd"):
            self._attr_translation_key = None
            self._attr_name = f"Fault {key[6:].upper()}"

    @property
    def extra_state_attributes(self):
        if self.key == "product_error":
            return {"errors": self.fan["errors"]}
        return {"fault_code": self.key[6:]} if self.key.startswith("fault_") else {}

    @property
    def is_on(self):
        return self.key in self.fan["problems"]
