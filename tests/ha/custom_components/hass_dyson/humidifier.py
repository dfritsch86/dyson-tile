"""Pretend humidifiers."""

from homeassistant.components.humidifier import HumidifierDeviceClass, HumidifierEntity, HumidifierEntityFeature

from .entity import PretendEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendHumidifier(home, name, "dyson_humidifier") for name, fan in home.fans.items() if "humidifier" in fan)


class PretendHumidifier(PretendEntity, HumidifierEntity):
    platform_name = "humidifier"
    _attr_device_class = HumidifierDeviceClass.HUMIDIFIER
    _attr_supported_features = HumidifierEntityFeature.MODES
    _attr_available_modes = ["normal", "auto"]
    _attr_min_humidity = 30
    _attr_max_humidity = 70

    @property
    def is_on(self):
        return self.values["on"]

    @property
    def mode(self):
        return self.values["mode"] if self.is_on else None

    @property
    def target_humidity(self):
        return self.values["target"]

    def change(self, **values):
        self.values.update(values)
        self.home.updated()

    async def async_turn_on(self, **kwargs):
        self.change(on=True)

    async def async_turn_off(self, **kwargs):
        self.change(on=False)

    async def async_set_humidity(self, humidity):
        self.change(target=humidity)

    async def async_set_mode(self, mode):
        self.change(mode=mode)
