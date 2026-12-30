"""Pretend Dyson fans for the tests, with the entities, keys and attributes of the real integration (0.41).

The service hass_dyson.reset puts everything back to the state below.
"""

import copy

from homeassistant.helpers.dispatcher import async_dispatcher_send

DOMAIN = "hass_dyson"
UPDATED = "pretend_dyson_updated"
PLATFORMS = ["fan", "humidifier", "select", "number", "switch", "sensor", "binary_sensor", "update", "button"]

FAULTS = ("aqs", "fltr", "hflr", "mflr", "tnke", "tnkp", "cldu", "etwd", "pwr", "wifi", "sys")


def purifier(name, on=True, speed=40, **more):
    """One with everything but the humidifier. The keys of "values" are the translation keys."""
    fan = {
        "name": name, "on": on, "speed": speed, "mode": "manual", "modes": ["auto", "manual"], "oscillating": on, "direction": "reverse", "available": True,
        "select": {"oscillation_mode": ["90°", ["45°", "90°", "180°", "350°", "custom"]]},
        "number": {"sleep_timer": [0, 0, 540, 15, "min"], "oscillation_center_angle": [173, 0, 350, 1, "°"], "oscillation_angle_span": [90, 0, 350, 1, "°"]},
        "switch": {"night_mode": False, "continuous_monitoring": True, "firmware_auto_update": False},
        "sensor": {"p25r": 4, "p10r": 6, "voc": 0.019, "no2": 12, "hcho": 0.002, "aqi": 33, "aqi_category": "good", "dominant_pollutant": "VOC",
                   "hepa_filter_life": 64, "connection_status": "local", "wifi_signal": -56, "temperature": 20.2, "humidity": 50},
        "problems": [], "errors": {},
    }
    for key, value in more.items():
        if isinstance(value, dict) and isinstance(fan.get(key), dict):
            fan[key].update(value)
        else:
            fan[key] = value
    return fan


FANS = {
    # With a humidifier.
    "living_room": purifier(
        "Living room Dyson",
        humidifier={"on": True, "mode": "normal", "target": 50},
        select={"oscillation_mode": ["90°", ["45°", "90°", "180°", "350°", "breeze", "custom"]], "water_hardness": ["Hard", ["Soft", "Medium", "Hard"]]},
        sensor={"next_cleaning_cycle": 571, "cleaning_time_remaining": 60},
    ),
    "bedroom": purifier("Bedroom Dyson", on=False, sensor={"p25r": 60, "voc": 0.075, "aqi": 128, "aqi_category": "poor", "dominant_pollutant": "PM2.5, VOC"}),
    # Auto mode: no speed of its own.
    "office": purifier("Office Dyson", speed=None, mode="auto", switch={"night_mode": True}, number={"sleep_timer": [105, 0, 540, 15, "min"]}, select={"oscillation_mode": ["custom", ["45°", "90°", "180°", "350°", "custom"]]}),
    # A long name, a filter to replace and a fault.
    "attic": purifier("Dyson in the small room under the roof", problems=["filter_replacement", "fault_tnke"],
                      sensor={"hepa_filter_life": 1, "carbon_filter_life": 8, "aqi": 170, "aqi_category": "very_poor", "p10r": 140, "voc": 0.3, "dominant_pollutant": "VOC"}),
    "cellar": purifier("Cellar Dyson", available=False),
    # A small one: it only blows and turns.
    "desk": purifier("Desk Dyson", modes=[], mode=None, direction=None, small=True,
                     select=None, number=None, switch=None, sensor=None),
}
FANS["desk"].update(
    select={"oscillation": ["40°", ["off", "15°", "40°", "70°"]]}, number={"sleep_timer": [0, 0, 540, 15, "min"]},
    switch={"night_mode": False}, sensor={"connection_status": "local", "filter_life": 80})
# As the one in the living room, each for tests that change something, so that the tests can run side by side.
FANS["studio"] = {**copy.deepcopy(FANS["living_room"]), "name": "Studio Dyson"}
FANS["loft"] = {**copy.deepcopy(FANS["living_room"]), "name": "Loft Dyson"}


class Home:
    """The state of all fans."""

    def __init__(self, hass):
        self.hass = hass
        self.fans = copy.deepcopy(FANS)

    def reset(self, only=None):
        """All of them, or one: {"fan": "bedroom"}."""
        for key, fan in copy.deepcopy(FANS).items():
            if only and key != only:
                continue
            self.fans[key].clear()
            self.fans[key].update(fan)
        self.updated()

    def updated(self):
        async_dispatcher_send(self.hass, UPDATED)


async def async_setup_entry(hass, entry):
    home = entry.runtime_data = Home(hass)

    async def reset(call):
        home.reset(call.data.get("fan"))

    async def change(call):
        """Any part of a fan, as a test needs it: {"fan": "bedroom", "sensor": {"voc": 0.3}}."""
        fan = home.fans[call.data["fan"]]
        for key, value in call.data.items():
            if key != "fan":
                fan[key] = {**fan[key], **value} if isinstance(value, dict) else value
        home.updated()

    hass.services.async_register(DOMAIN, "reset", reset)
    hass.services.async_register(DOMAIN, "change", change)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
