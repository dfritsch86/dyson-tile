// Runs in the page: gives the small graphs an invented day, and the tile an invented day of the air quality index, with a gap of an hour while the Dyson was off the network.
module.exports = () => {
  const { hass } = document.querySelector('home-assistant');
  // Home Assistant makes a new "hass" with every change in the home, but the connection stays.
  const { connection } = hass;
  const send = connection.sendMessagePromise.bind(connection);
  const bump = (x, at, width, height) => height * Math.exp(-(((x - at) / width) ** 2));
  connection.sendMessagePromise = (message, ...more) => {
    if (message.type !== 'history/history_during_period') return send(message, ...more);
    const end = Date.now() / 1000;
    const states = Array.from({ length: 480 }, (_, i) => {
      const x = i / 480;
      const value = 34 + 4 * Math.sin(x * 21) + 2 * Math.sin(x * 57) + bump(x, 0.2, 0.035, 38) + bump(x, 0.55, 0.05, 125) + bump(x, 0.61, 0.03, 75) + bump(x, 0.7, 0.05, 45);
      return { s: x > 0.82 && x < 0.86 ? 'unavailable' : String(Math.round(value)), lu: end - 86400 * (1 - x) };
    });
    return Promise.resolve({ [message.entity_ids[0]]: states });
  };
  // The small graphs, around the present value.
  const subscribe = connection.subscribeMessage.bind(connection);
  connection.subscribeMessage = (callback, message, ...more) => {
    if (message.type !== 'history/stream') return subscribe(callback, message, ...more);
    const end = Date.now() / 1000;
    callback({ start_time: end - 86400, end_time: end, states: Object.fromEntries(message.entity_ids.map((id) => {
      const now = Number(hass.states[id].state);
      const shift = id.length;
      return [id, Array.from({ length: 96 }, (_, i) => {
        const x = i / 95;
        const wave = 1 + (1 - x) * (0.3 * Math.sin(x * 17 + shift) + 0.15 * Math.sin(x * 41 + shift)) + bump(x, 0.35 + (shift % 5) / 10, 0.06, 1.2);
        return { s: String(now * wave), lu: end - 86400 * (1 - x) };
      })];
    })) });
    return Promise.resolve(() => {});
  };
};
