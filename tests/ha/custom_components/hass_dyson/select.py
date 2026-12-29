"""Pretend lists of options: [chosen, options]."""

from homeassistant.components.select import SelectEntity

from .entity import PretendEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendSelect)


class PretendSelect(PretendEntity, SelectEntity):
    platform_name = "select"

    @property
    def current_option(self):
        return self.values[self.key][0]

    @property
    def options(self):
        return self.values[self.key][1]

    async def async_select_option(self, option):
        # As the real one: choosing an angle also starts the movement.
        if self.key.startswith("oscillation"):
            self.fan["oscillating"] = option != "off"
            # As seen on a real one: with a humidifier, it ignores the wide presets.
            if "breeze" in self.options and option in ("180°", "350°"):
                self.home.updated()
                return
            if "oscillation_angle_span" in self.fan["number"] and option[:-1].isdigit():
                self.fan["number"]["oscillation_angle_span"][0] = int(option[:-1])
        self.set([option, self.options])
