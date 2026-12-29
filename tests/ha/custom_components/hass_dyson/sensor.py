"""Pretend sensors."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass

from .entity import PretendEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendSensor)


UNITS = {"p25r": "μg/m³", "p10r": "μg/m³", "no2": "μg/m³", "voc": "mg/m³", "hcho": "mg/m³", "hepa_filter_life": "%", "carbon_filter_life": "%", "filter_life": "%",
         "wifi_signal": "dBm", "temperature": "°C", "humidity": "%", "next_cleaning_cycle": "h", "cleaning_time_remaining": "min"}
CLASSES = {"next_cleaning_cycle": SensorDeviceClass.DURATION, "cleaning_time_remaining": SensorDeviceClass.DURATION, "temperature": SensorDeviceClass.TEMPERATURE,
           "wifi_signal": SensorDeviceClass.SIGNAL_STRENGTH}


class PretendSensor(PretendEntity, SensorEntity):
    platform_name = "sensor"

    def __init__(self, home, fan, key):
        super().__init__(home, fan, key)
        self._attr_native_unit_of_measurement = UNITS.get(key)
        self._attr_device_class = CLASSES.get(key)
        if not isinstance(self.values[key], str):
            self._attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self):
        return self.values[self.key]
