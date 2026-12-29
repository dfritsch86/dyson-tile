"""Pretend fans."""

from homeassistant.components.fan import FanEntity, FanEntityFeature as Feature

from .entity import PretendEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendFan(home, name, "dyson_fan") for name in home.fans)


class PretendFan(PretendEntity, FanEntity):
    platform_name = "fan"
    _attr_percentage_step = 10

    @property
    def supported_features(self):
        features = Feature.SET_SPEED | Feature.OSCILLATE | Feature.TURN_ON | Feature.TURN_OFF
        if self.fan["modes"]:
            features |= Feature.PRESET_MODE
        if self.fan["direction"]:
            features |= Feature.DIRECTION
        return features

    @property
    def speed_count(self):
        return 10

    @property
    def is_on(self):
        return self.fan["on"]

    @property
    def percentage(self):
        return self.fan["speed"]

    @property
    def preset_modes(self):
        return self.fan["modes"] or None

    @property
    def preset_mode(self):
        return self.fan["mode"]

    @property
    def oscillating(self):
        return self.fan["oscillating"]

    @property
    def current_direction(self):
        return self.fan["direction"]

    def change(self, **values):
        self.fan.update(values)
        self.home.updated()

    async def async_turn_on(self, percentage=None, preset_mode=None, **kwargs):
        self.change(on=True, speed=percentage or self.fan["speed"])

    async def async_turn_off(self, **kwargs):
        self.change(on=False)

    async def async_set_percentage(self, percentage):
        self.change(on=percentage > 0, speed=percentage)

    async def async_set_preset_mode(self, preset_mode):
        self.change(mode=preset_mode)

    async def async_oscillate(self, oscillating):
        self.change(oscillating=oscillating)

    async def async_set_direction(self, direction):
        self.change(direction=direction)
