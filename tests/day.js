// Runs in the page: gives the tile an invented day of the air quality index, with a gap of an hour while the Dyson was off the network.
module.exports = () => {
  const { _hass: hass } = document.querySelector('home-assistant').hass && (function find(root) {
    for (const node of root.querySelectorAll('*')) {
      if (node.localName === 'dyson-tile') return node;
      const found = node.shadowRoot && find(node.shadowRoot);
      if (found) return found;
    }
    return undefined;
  }(document));
  const { callWS } = hass;
  const bump = (x, at, width, height) => height * Math.exp(-(((x - at) / width) ** 2));
  hass.callWS = (message) => {
    if (message.type !== 'history/history_during_period') return callWS(message);
    const end = Date.now() / 1000;
    const states = Array.from({ length: 480 }, (_, i) => {
      const x = i / 480;
      const value = 34 + 4 * Math.sin(x * 21) + 2 * Math.sin(x * 57) + bump(x, 0.2, 0.035, 38) + bump(x, 0.55, 0.05, 125) + bump(x, 0.61, 0.03, 75) + bump(x, 0.7, 0.05, 45);
      return { s: x > 0.82 && x < 0.86 ? 'unavailable' : String(Math.round(value)), lu: end - 86400 * (1 - x) };
    });
    return Promise.resolve({ [message.entity_ids[0]]: states });
  };
};
