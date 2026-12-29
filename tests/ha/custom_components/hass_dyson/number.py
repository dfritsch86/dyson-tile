"""Pretend numbers: [value, min, max, step, unit]."""

from homeassistant.components.number import NumberEntity

from .entity import PretendEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendNumber)


class PretendNumber(PretendEntity, NumberEntity):
    platform_name = "number"

    def __init__(self, home, fan, key):
        super().__init__(home, fan, key)
        _, self._attr_native_min_value, self._attr_native_max_value, self._attr_native_step, self._attr_native_unit_of_measurement = self.values[key]

    @property
    def native_value(self):
        return self.values[self.key][0]

    async def async_set_native_value(self, value):
        if self.key == "oscillation_angle_span":
            # As the real one: it starts moving, and a width like that of a preset counts as the preset.
            value = min(value, 344)
            mode = self.fan["select"]["oscillation_mode"]
            mode[0] = f"{value:.0f}°" if value in (45, 90, 180) else "custom"
            self.fan["oscillating"] = True
        self.set([value, *self.values[self.key][1:]])
