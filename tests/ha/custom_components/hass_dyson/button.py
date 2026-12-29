"""The pretend button to connect again."""

from homeassistant.components.button import ButtonEntity

from .entity import PretendEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendButton(home, name, "reconnect") for name in home.fans)


class PretendButton(PretendEntity, ButtonEntity):
    platform_name = "button"

    async def async_press(self):
        """Nothing to do."""
