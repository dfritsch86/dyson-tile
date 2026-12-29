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
        self.set([option, self.options])
