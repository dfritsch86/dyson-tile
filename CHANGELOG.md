# Changelog

## 0.14.0 (2027-01-01)

- See air quality, mode and fan speed above the full-width speed slider. Use the power button beside the readings.

## 0.13.0 (2027-01-01)

- Find airflow direction under Oscillation and open Settings and Device directly from the main dialog.
- Open the tile dialog from a dashboard link or notification with an optional deep link.
- Keep the tile and dialog up to date as entities change. Respect custom tap actions and restore keyboard focus when navigating the dialog.

## 0.12.1 (2026-12-31)

- Version bump to stay in sync with the other cards.

## 0.12.0 (2026-12-30)

**Better**
- If there is a single problem, the badge on the tile shows its icon, such as a filter. Before, it was always an exclamation mark.
- The readme explains how to add features to the tile.

**Fixed**
- The pop-up no longer stops updating when the dashboard is rebuilt while it is open, for example after a lost connection. Everything in it stays up to date, and its buttons keep working.

**Changed**
- The card now needs Home Assistant 2026.9 or newer (before: 2026.8).
- The version jumps from 0.4.0 to 0.12.0: from now on, Heater Tile, Dyson Tile and Hue Room Tile always have the same number, because they share a part of their code.

## 0.4.0 (2026-12-30)

**New**
- **Warnings are orange**: a filter that needs replacing, cleaning, maintenance or a weak Wi-Fi connection now has an orange badge. Red is only for errors that keep the Dyson, or a part of it, from working, such as a motor fault or an empty water tank. If there are several problems, the badge has the color of the worst one.
- **Show errors and warnings** in the card's settings (`show_problems`): switch it off if you do not want problems on the tile. The pop-up still lists them.

**Better**
- The readme says at the top which integration the card needs, and has pictures of the features next to their explanations.

## 0.3.0 (2026-12-30)

**Better**
- You can now see at a glance whether a switch in the pop-up is on: **on** has the full color, **off** a light version of it with a colored icon. Before, both had the same color.
- Grey now only means that a switch cannot be used at the moment. The switch for the oscillation keeps its color when it is off.

## 0.2.0 (2026-12-30)

**New**
- The details of an entity in the pop-up have the icons for its **history** and **settings** at the top right, as in Home Assistant.
- Other cards and badges on the same page can open the pop-up, or one of its pages, for example the air quality from a badge. See [Open it from elsewhere](https://github.com/dfritsch86/dyson-tile#open-it-from-elsewhere).

## 0.1.0 (2026-12-30)

The first version.

- **Tile**: switch your Dyson on or off, set its speed, and see how good the air is. A problem, such as an empty water tank or a worn filter, shows up right there.
- **Pop-up**: speed, mode, oscillation and direction first. Air quality, aim and width, humidifier and settings have pages of their own.
- **Air quality** of the last 24 hours, in the colors of its categories. Drag over the graph to read it.
- **Aim and width** with a picture from above, and buttons for single degrees.
- Adapts to what your model can do, and to your theme.
- In English, Dutch, French, German, Italian and Spanish.
