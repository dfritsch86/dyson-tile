# Dyson Tile

Control a Dyson fan or purifier from one small tile that looks like it belongs to Home Assistant. Switch it on or off, set its speed, see how good the air is, and tap its name for a pop-up with everything else. Pick the fan and you are done: the card finds the rest itself.

**Made for one specific integration:** this card only works with the custom integration [**Dyson** by cmgrayb](https://github.com/cmgrayb/hass-dyson) (`hass_dyson`). Install that first. Other Dyson integrations do not work with it.

<img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/demo.gif" width="309" alt="Setting the speed on the tile, opening the pop-up, choosing an oscillation, reading the air quality of the day with a finger, and aiming the Dyson">

| Light | Dark |
| --- | --- |
| ![The pop-up with speed, mode, oscillation, direction and the topics below](https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/popup-light.png) | ![The pop-up in dark mode](https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/popup-dark.png) |

- Follows your theme, in light and dark mode
- Shows how good the air is, in words and colors, with a graph of the last 24 hours
- Tells you when something needs attention, such as an empty water tank or a worn filter
- Aims the Dyson with a picture from above, to the degree
- Covers the humidifier, night mode, timer, filters and connection, as far as your model has them
- Set up in the visual editor, no YAML needed
- Needs no other custom card

## Requirements

- Home Assistant 2026.9 or newer (tested with 2026.12)
- The custom integration [Dyson by cmgrayb](https://github.com/cmgrayb/hass-dyson) (`hass_dyson`, tested with 0.41), set up with your Dyson

## Installation

[![Open this repository in your Home Assistant.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=dfritsch86&repository=dyson-tile&category=plugin)

Or by hand: open **Settings > Marketplace**, choose **Add from link** and enter `https://github.com/dfritsch86/dyson-tile`. Then install **Dyson Tile** and reload the page.

## Usage

Add a card to your dashboard, choose **Dyson Tile** and pick your Dyson. In YAML:

```yaml
type: custom:dyson-tile
entity: fan.living_room
```

<img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/tiles.png" width="412" alt="Three tiles: a Dyson at 40 percent with good air, one that is off, and one in auto mode">

| Option | Description |
| --- | --- |
| `entity` | **Required.** The fan of your Dyson |
| `name` | A text, or a combination of entity, device, area and floor name |
| `icon` | An icon instead of the fan's own |
| `color` | A color such as `teal` or `#8855ff` (default: that of fans in your theme) |
| `state_content` | What the tile says below the name, one or a list of: `speed`, `air_quality`, `preset_mode`, `air_quality_index`, `filter_life`, `last_changed`, or an attribute of the fan (default: `speed` and `air_quality`) |
| `hide_state` | `true` leaves only the name |
| `show_problems` | `false` leaves errors and warnings to the pop-up: no badge on the icon, and the air quality stays below the name (default: `true`) |
| `features` | The controls on the tile, see [Features](#features): `fan-speed`, `fan-preset-modes`, `fan-oscillate`, `fan-direction`, `toggle` (default: the speed slider next to the name). `[]` for none |
| `features_position` | `bottom`: all below the name. `inline`: the first one next to the name, the others below. Without `features`, the slider is `inline`; with them, the default is `bottom` |
| `tap_action` | An [action](https://www.home-assistant.io/dashboards/actions/) for a tap on the name, instead of the pop-up |
| `icon_tap_action` | An action for a tap on the icon, instead of switching the Dyson |
| `hold_action`, `icon_hold_action` | An action for holding the name or the icon (default: none) |
| `double_tap_action`, `icon_double_tap_action` | An action for a double tap on the name or the icon (default: none). With it, a single tap reacts a moment later |

### Features

Add them in the card's settings with **Add feature**, as on Home Assistant's own tile, and drag them into the order you like.

The speed can also be a row of buttons. Home Assistant shows them only where they have enough room, otherwise a slider. Put the feature below the name for that.

<img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/speed-buttons.png" width="412" alt="A tile with the speeds 1 to 10 as buttons, and the oscillation below">

## Open from a badge or notification

Under **Content → Deep link**, enter a unique name such as `fan` (YAML option `deep_link: fan`). Add `#fan` to the URL of the view containing the tile, for example `/dashboard-home/room#fan`. Use that path as the badge’s navigation path or the notification’s destination. The tile opens its dialog once and removes the fragment. Leave the field empty to disable this behavior.

## The pop-up

The header shows air quality, the air quality index, mode and fan speed when available. Drag the full-width slider to change the speed, tap the fan icon or power button to switch power or tap the header text for fan details. Air quality, humidifier, Settings and Device open directly from the first page. Reconnect is in Settings. Device shows filter life, firmware and connection status. Your model decides what is there.

![Air quality, expanded oscillation controls, humidifier, settings and device](https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/pages.png)

- **Details**: tap the name of a row for Home Assistant's own details of that entity, with its history and settings at the top right.
- **Air quality**: the graph takes the colors of Dyson's categories, from good to severe. Drag over it with a finger or the mouse to read the time, index and category.

  <img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/air-graph.png" width="380" alt="The graph of the air quality index, with the time, index and category of one moment">

- **Aim and width**: the picture shows the Dyson from above, with the part of the room it blows into. Drag the sliders, or use − and + for single degrees. Hold a button to keep counting.

  <img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/aim.png" width="388" alt="The Dyson from above with the area it blows into, and sliders for aim and sweep width">

- **Timer**: while it runs, the first page says when the Dyson turns off.

  <img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/timer.png" width="376" alt="A row that says when the Dyson turns off">

### Open it from elsewhere

Any badge or card on the same page can open the pop-up, or one of its pages directly. For example, a badge with the air quality that opens the graph:

```yaml
type: entity
entity: sensor.living_room_air_quality_category
tap_action:
  action: fire-dom-event
  dyson_tile:
    entity: fan.living_room
    page: air_quality
```

`page` is `air_quality`, `aim`, `humidifier`, `settings` or `device`. Without it, the first page opens. The Dyson Tile of that fan must be on the same page of the dashboard.

<img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/badge.png" width="412" alt="A badge with the air quality above the tile">

## How it behaves

- **Icon**: switches the Dyson on or off.
- **Problems**: the most urgent one takes the place of the air quality on the tile, with a badge: **red** for an error that keeps the Dyson, or a part of it, from working (such as a motor fault or an empty water tank), **orange** for a warning while it still works (such as a filter that needs replacing). If there are several, the badge has their number and the color of the worst one, and the pop-up lists them all at the top. They are the faults that the integration reports, a filter with 10% or less, and a lost connection. For faults without a sensor of their own, enable the integration's sensor **Product Error**, which is off by default. If you do not want problems on the tile, switch off **Show errors and warnings** in the card's settings; the pop-up still lists them.

  <img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/problems.png" width="412" alt="A tile with a red badge for an empty water tank and two more problems, and one with an orange badge for a filter">

- **Oscillation**: use the arrow beside Oscillation to show the aim and sweep width controls. Models with the Breeze mode offer 45°, 90° and Breeze, as in Dyson's app. The integration also lists 180° and 350° there, but these Dysons ignore them. Set a wider range with the sweep width; the menu then says "Custom".
- **Humidifier in auto mode**: the Dyson chooses the target humidity itself, so its slider is locked. It is locked too while the humidifier is off.

  <img src="https://raw.githubusercontent.com/dfritsch86/dyson-tile/main/images/humidifier.png" width="370" alt="The mode Auto, and the locked slider of the target humidity below it">

- **Languages**: English, Dutch, French, German, Italian and Spanish. Other languages show the texts of the card in English.

The card is built from Home Assistant's own elements: the icon, the name, the sliders, the menus, the features and the pop-up. That is why it looks and reacts like the tile card and follows your theme. They are not an official interface for custom cards, so an update of Home Assistant can require an update of this card.

Every change is tested automatically in several versions of Home Assistant, see [tests](https://github.com/dfritsch86/dyson-tile/tree/main/tests). The [changelog](https://github.com/dfritsch86/dyson-tile/blob/main/CHANGELOG.md) lists what is new.

Something not working? Please [open an issue](https://github.com/dfritsch86/dyson-tile/issues) and name your model. The first version was developed with a humidifier model, so on others something may look wrong, for example the direction in the picture of aim and width.

## License

MIT. This project is not connected with Dyson.
