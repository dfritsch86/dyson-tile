/*!
 * Dyson Tile for Home Assistant
 * A Dyson fan or purifier in one row, in the look of Home Assistant's own tiles, with a pop-up for everything else.
 * Needs the hass_dyson integration (https://github.com/cmgrayb/hass-dyson). No dependencies, no build step. MIT license.
 */
(() => {
  'use strict';

  const VERSION = '0.1.0';
  const INTEGRATION = 'hass_dyson';

  // ---------------------------------------------------------------- helpers

  const el = (tag, cls, props) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return Object.assign(node, props);
  };
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const isGone = (st) => !st || st.state === 'unavailable';
  const isKnown = (st) => !isGone(st) && st.state !== 'unknown';
  const isOn = (st) => !!st && st.state === 'on';
  const numberOf = (st) => (isKnown(st) && Number.isFinite(Number(st.state)) ? Number(st.state) : undefined);

  const OFF = 'var(--state-inactive-color, #9e9e9e)';
  const FAN = 'var(--state-fan-active-color, var(--cyan-color, #00bcd4))';
  const WATER = 'var(--blue-color, #2196f3)';
  const RED = 'var(--red-color, #f44336)';

  // The air quality categories of Dyson, with the colors of its app.
  const CATEGORIES = ['good', 'fair', 'poor', 'very_poor', 'extremely_poor', 'severe'];
  const AIR_COLORS = ['var(--green-color, #4caf50)', 'var(--yellow-color, #ffeb3b)', 'var(--orange-color, #ff9800)', RED, '#8b1a1a',
    'var(--purple-color, #926bc7)'];
  // Where each category starts, as in the integration (const.py). It measures VOC in thousandths of what it shows.
  const POLLUTANTS = [
    { id: 'pm25', keys: ['p25r', 'pm25', 'pact'], name: 'PM2.5', icon: 'mdi:blur', limits: [36, 54, 71, 151, 251] },
    { id: 'pm10', keys: ['p10r', 'pm10'], name: 'PM10', icon: 'mdi:blur-linear', limits: [51, 76, 101, 351, 421] },
    { id: 'voc', keys: ['voc'], name: 'VOC', icon: 'mdi:molecule', limits: [0.031, 0.07, 0.09, 0.251, 0.501] },
    { id: 'no2', keys: ['no2'], name: 'NO₂', icon: 'mdi:molecule', limits: [54, 101, 361, 650, 1250] },
    { id: 'hcho', keys: ['hcho'], text: 'hcho', icon: 'mdi:flask-outline', limits: [0.1, 0.3, 0.5] },
    { id: 'co2', keys: ['co2'], name: 'CO₂', icon: 'mdi:molecule-co2', limits: [441, 941, 1241, 1541, 3051] },
  ];

  // The words Home Assistant and the integration have no translation for. Everything else comes from them.
  const TEXT = {
    en: { modes: { auto: 'Auto', manual: 'Manual', normal: 'Manual', heat: 'Heat' }, waters: { soft: 'Soft', medium: 'Medium', hard: 'Hard' },
      states: { local: 'Local', cloud: 'Cloud', breeze: 'Breeze', custom: 'Custom' },
      mode: 'Mode', oscillation: 'Oscillation', air: 'Air quality', airflow: 'Airflow', aim: 'Aim', width: 'Sweep width', direction: 'Direction', front: 'Front', back: 'Back',
      humidifier: 'Humidifier', target: 'Target humidity', hardness: 'Water hardness', cleaning: 'Next cleaning', cleaningLeft: 'Cleaning time left', settings: 'Settings', night: 'Night', nightMode: 'Night mode', timer: 'Turn off after', device: 'Device',
      filter: 'Filter', hepa: 'HEPA filter', carbon: 'Carbon filter', left: '{n} left', monitoring: 'Air monitoring when off', updates: 'Automatic updates', firmware: 'Firmware', upToDate: 'Up to date', update: 'Update available', connection: 'Connection', reconnect: 'Reconnect',
      index: 'Index {n}', mostly: 'mostly {s}', pollutants: 'Pollutants, last 24 hours', hcho: 'Formaldehyde', replace: 'Replace filter', lost: 'Not connected', off: 'Off',
      quality: ['Good', 'Fair', 'Poor', 'Very poor', 'Extremely poor', 'Severe'], airs: ['Good air', 'Fair air', 'Poor air', 'Very poor air', 'Extremely poor air', 'Severe air'],
      entity: 'Dyson fan or purifier', stateContent: 'State content', hideState: 'Hide state', cSpeed: 'Speed', cMode: 'Mode', cIndex: 'Air quality index', cFilter: 'Filter life', cChanged: 'Last changed', content: 'Default: speed and air quality. A problem takes the place of the air quality.',
      tap: 'Default: opens the pop-up', iconTap: 'Default: switches the Dyson on or off' },
    de: { modes: { auto: 'Auto', manual: 'Manuell', normal: 'Manuell', heat: 'Heizen' }, waters: { soft: 'Weich', medium: 'Mittel', hard: 'Hart' },
      states: { local: 'Lokal', cloud: 'Cloud', breeze: 'Brise', custom: 'Eigene' },
      mode: 'Modus', oscillation: 'Schwenken', air: 'Luftqualität', airflow: 'Luftstrom', aim: 'Ausrichtung', width: 'Schwenkbereich', direction: 'Richtung', front: 'Vorne', back: 'Hinten',
      humidifier: 'Befeuchter', target: 'Zielfeuchte', hardness: 'Wasserhärte', cleaning: 'Nächste Reinigung', cleaningLeft: 'Restzeit der Reinigung', settings: 'Einstellungen', night: 'Nacht', nightMode: 'Nachtmodus', timer: 'Ausschalten nach', device: 'Gerät',
      filter: 'Filter', hepa: 'HEPA-Filter', carbon: 'Aktivkohlefilter', left: 'noch {n}', monitoring: 'Luft messen, wenn aus', updates: 'Automatische Updates', firmware: 'Firmware', upToDate: 'Aktuell', update: 'Update verfügbar', connection: 'Verbindung', reconnect: 'Neu verbinden',
      index: 'Index {n}', mostly: 'vor allem {s}', pollutants: 'Schadstoffe, letzte 24 Stunden', hcho: 'Formaldehyd', replace: 'Filter wechseln', lost: 'Nicht verbunden', off: 'Aus',
      quality: ['Gut', 'Mäßig', 'Schlecht', 'Sehr schlecht', 'Extrem schlecht', 'Gefährlich'], airs: ['Gute Luft', 'Mäßige Luft', 'Schlechte Luft', 'Sehr schlechte Luft', 'Extrem schlechte Luft', 'Gefährliche Luft'],
      entity: 'Dyson-Ventilator oder -Luftreiniger', stateContent: 'Statusinhalt', hideState: 'Status ausblenden', cSpeed: 'Geschwindigkeit', cMode: 'Modus', cIndex: 'Luftqualitätsindex', cFilter: 'Filterzustand', cChanged: 'Zuletzt geändert', content: 'Standard: Geschwindigkeit und Luftqualität. Ein Problem steht an der Stelle der Luftqualität.',
      tap: 'Standard: öffnet das Pop-up', iconTap: 'Standard: schaltet den Dyson ein oder aus' },
    es: { modes: { auto: 'Auto', manual: 'Manual', normal: 'Manual', heat: 'Calor' }, waters: { soft: 'Blanda', medium: 'Media', hard: 'Dura' },
      states: { local: 'Local', cloud: 'Nube', breeze: 'Brisa', custom: 'Personalizada' },
      mode: 'Modo', oscillation: 'Oscilación', air: 'Calidad del aire', airflow: 'Flujo de aire', aim: 'Orientación', width: 'Ángulo de giro', direction: 'Dirección', front: 'Delante', back: 'Detrás',
      humidifier: 'Humidificador', target: 'Humedad deseada', hardness: 'Dureza del agua', cleaning: 'Próxima limpieza', cleaningLeft: 'Tiempo de limpieza restante', settings: 'Ajustes', night: 'Noche', nightMode: 'Modo nocturno', timer: 'Apagar después de', device: 'Dispositivo',
      filter: 'Filtro', hepa: 'Filtro HEPA', carbon: 'Filtro de carbón', left: 'queda {n}', monitoring: 'Medir el aire apagado', updates: 'Actualizaciones automáticas', firmware: 'Firmware', upToDate: 'Actualizado', update: 'Actualización disponible', connection: 'Conexión', reconnect: 'Reconectar',
      index: 'Índice {n}', mostly: 'sobre todo {s}', pollutants: 'Contaminantes, últimas 24 horas', hcho: 'Formaldehído', replace: 'Cambiar filtro', lost: 'Sin conexión', off: 'Apagado',
      quality: ['Buena', 'Aceptable', 'Mala', 'Muy mala', 'Extremadamente mala', 'Peligrosa'], airs: ['Aire bueno', 'Aire aceptable', 'Aire malo', 'Aire muy malo', 'Aire pésimo', 'Aire peligroso'],
      entity: 'Ventilador o purificador Dyson', stateContent: 'Contenido del estado', hideState: 'Ocultar estado', cSpeed: 'Velocidad', cMode: 'Modo', cIndex: 'Índice de calidad del aire', cFilter: 'Vida del filtro', cChanged: 'Último cambio', content: 'Por defecto: velocidad y calidad del aire. Un problema ocupa el lugar de la calidad del aire.',
      tap: 'Por defecto: abre la ventana', iconTap: 'Por defecto: enciende o apaga el Dyson' },
    fr: { modes: { auto: 'Auto', manual: 'Manuel', normal: 'Manuel', heat: 'Chauffage' }, waters: { soft: 'Douce', medium: 'Moyenne', hard: 'Dure' },
      states: { local: 'Local', cloud: 'Cloud', breeze: 'Brise', custom: 'Personnalisée' },
      mode: 'Mode', oscillation: 'Oscillation', air: 'Qualité de l\'air', airflow: 'Flux d\'air', aim: 'Orientation', width: 'Angle de balayage', direction: 'Direction', front: 'Avant', back: 'Arrière',
      humidifier: 'Humidificateur', target: 'Humidité cible', hardness: 'Dureté de l\'eau', cleaning: 'Prochain nettoyage', cleaningLeft: 'Nettoyage restant', settings: 'Paramètres', night: 'Nuit', nightMode: 'Mode nuit', timer: 'Éteindre après', device: 'Appareil',
      filter: 'Filtre', hepa: 'Filtre HEPA', carbon: 'Filtre à charbon', left: 'reste {n}', monitoring: 'Mesurer l\'air à l\'arrêt', updates: 'Mises à jour automatiques', firmware: 'Micrologiciel', upToDate: 'À jour', update: 'Mise à jour disponible', connection: 'Connexion', reconnect: 'Reconnecter',
      index: 'Indice {n}', mostly: 'surtout {s}', pollutants: 'Polluants, dernières 24 heures', hcho: 'Formaldéhyde', replace: 'Remplacer le filtre', lost: 'Non connecté', off: 'Éteint',
      quality: ['Bonne', 'Correcte', 'Mauvaise', 'Très mauvaise', 'Extrêmement mauvaise', 'Dangereuse'], airs: ['Air bon', 'Air correct', 'Air mauvais', 'Air très mauvais', 'Air extrêmement mauvais', 'Air dangereux'],
      entity: 'Ventilateur ou purificateur Dyson', stateContent: 'Contenu de l\'état', hideState: 'Masquer l\'état', cSpeed: 'Vitesse', cMode: 'Mode', cIndex: 'Indice de qualité de l\'air', cFilter: 'Durée de vie du filtre', cChanged: 'Dernière modification', content: 'Par défaut : vitesse et qualité de l\'air. Un problème prend la place de la qualité de l\'air.',
      tap: 'Par défaut : ouvre la fenêtre', iconTap: 'Par défaut : allume ou éteint le Dyson' },
    it: { modes: { auto: 'Auto', manual: 'Manuale', normal: 'Manuale', heat: 'Caldo' }, waters: { soft: 'Dolce', medium: 'Media', hard: 'Dura' },
      states: { local: 'Locale', cloud: 'Cloud', breeze: 'Brezza', custom: 'Personalizzata' },
      mode: 'Modalità', oscillation: 'Oscillazione', air: 'Qualità dell\'aria', airflow: 'Flusso d\'aria', aim: 'Orientamento', width: 'Ampiezza', direction: 'Direzione', front: 'Avanti', back: 'Dietro',
      humidifier: 'Umidificatore', target: 'Umidità desiderata', hardness: 'Durezza dell\'acqua', cleaning: 'Prossima pulizia', cleaningLeft: 'Pulizia rimanente', settings: 'Impostazioni', night: 'Notte', nightMode: 'Modalità notte', timer: 'Spegni dopo', device: 'Dispositivo',
      filter: 'Filtro', hepa: 'Filtro HEPA', carbon: 'Filtro al carbone', left: 'resta {n}', monitoring: 'Misura l\'aria da spento', updates: 'Aggiornamenti automatici', firmware: 'Firmware', upToDate: 'Aggiornato', update: 'Aggiornamento disponibile', connection: 'Connessione', reconnect: 'Riconnetti',
      index: 'Indice {n}', mostly: 'soprattutto {s}', pollutants: 'Inquinanti, ultime 24 ore', hcho: 'Formaldeide', replace: 'Sostituisci filtro', lost: 'Non connesso', off: 'Spento',
      quality: ['Buona', 'Discreta', 'Scarsa', 'Molto scarsa', 'Pessima', 'Pericolosa'], airs: ['Aria buona', 'Aria discreta', 'Aria scarsa', 'Aria molto scarsa', 'Aria pessima', 'Aria pericolosa'],
      entity: 'Ventilatore o purificatore Dyson', stateContent: 'Contenuto dello stato', hideState: 'Nascondi stato', cSpeed: 'Velocità', cMode: 'Modalità', cIndex: 'Indice di qualità dell\'aria', cFilter: 'Durata del filtro', cChanged: 'Ultima modifica', content: 'Predefinito: velocità e qualità dell\'aria. Un problema prende il posto della qualità dell\'aria.',
      tap: 'Predefinito: apre la finestra', iconTap: 'Predefinito: accende o spegne il Dyson' },
    nl: { modes: { auto: 'Auto', manual: 'Handmatig', normal: 'Handmatig', heat: 'Warmte' }, waters: { soft: 'Zacht', medium: 'Gemiddeld', hard: 'Hard' },
      states: { local: 'Lokaal', cloud: 'Cloud', breeze: 'Bries', custom: 'Aangepast' },
      mode: 'Modus', oscillation: 'Zwenken', air: 'Luchtkwaliteit', airflow: 'Luchtstroom', aim: 'Richting', width: 'Zwenkbereik', direction: 'Kant', front: 'Voor', back: 'Achter',
      humidifier: 'Bevochtiger', target: 'Gewenste vochtigheid', hardness: 'Waterhardheid', cleaning: 'Volgende reiniging', cleaningLeft: 'Resterende reiniging', settings: 'Instellingen', night: 'Nacht', nightMode: 'Nachtmodus', timer: 'Uitschakelen na', device: 'Apparaat',
      filter: 'Filter', hepa: 'HEPA-filter', carbon: 'Koolstoffilter', left: 'nog {n}', monitoring: 'Lucht meten als uit', updates: 'Automatische updates', firmware: 'Firmware', upToDate: 'Bijgewerkt', update: 'Update beschikbaar', connection: 'Verbinding', reconnect: 'Opnieuw verbinden',
      index: 'Index {n}', mostly: 'vooral {s}', pollutants: 'Vervuiling, laatste 24 uur', hcho: 'Formaldehyde', replace: 'Filter vervangen', lost: 'Niet verbonden', off: 'Uit',
      quality: ['Goed', 'Redelijk', 'Slecht', 'Zeer slecht', 'Extreem slecht', 'Gevaarlijk'], airs: ['Goede lucht', 'Redelijke lucht', 'Slechte lucht', 'Zeer slechte lucht', 'Extreem slechte lucht', 'Gevaarlijke lucht'],
      entity: 'Dyson-ventilator of -luchtreiniger', stateContent: 'Inhoud van de status', hideState: 'Status verbergen', cSpeed: 'Snelheid', cMode: 'Modus', cIndex: 'Luchtkwaliteitsindex', cFilter: 'Levensduur filter', cChanged: 'Laatst gewijzigd', content: 'Standaard: snelheid en luchtkwaliteit. Een probleem komt op de plaats van de luchtkwaliteit.',
      tap: 'Standaard: opent de pop-up', iconTap: 'Standaard: schakelt de Dyson in of uit' },
  };
  const textFor = (language) => TEXT[(language || 'en').split('-')[0]] || TEXT.en;
  // The editor form gets no data, but Home Assistant sets the page's language.
  const editorText = () => textFor(document.documentElement.lang);
  const put = (text, value) => text.replace(/\{.\}/, value);

  function formatNumber(value, language, options) {
    try {
      return new Intl.NumberFormat(language, options).format(value);
    } catch (err) {
      return String(value);
    }
  }

  // A color of Home Assistant's color picker: one of the theme, or any CSS color.
  function cssColor(value) {
    if (!value || value === 'state') return undefined;
    const name = `--${value}-color`;
    if (/^[a-z-]+$/.test(value) && getComputedStyle(document.body).getPropertyValue(name).trim()) return `var(${name})`;
    return CSS.supports('color', value) ? value : undefined;
  }

  // Everything the card shows, from the fan alone: the other entities belong to the same device. The integration
  // gives each one a fixed key for its translations, which stays the same when somebody renames the entity.
  function readDyson(hass, config) {
    const { states, entities } = hass;
    const fan = states[config.entity];
    if (!fan) return { error: `Entity not found: ${config.entity}` };
    const { device_id: device, platform } = entities[config.entity] || {};
    if (platform !== INTEGRATION) return { error: `${config.entity} is not a fan of the Dyson integration (hass_dyson)` };
    const own = Object.values(entities).filter((e) => e.device_id === device && !e.hidden && states[e.entity_id]);
    const find = (domain, ...keys) => {
      const found = keys.flatMap((key) => own.filter((e) => e.translation_key === key && e.entity_id.startsWith(`${domain}.`)))
        .map((e) => states[e.entity_id]);
      return found.find(isKnown) || found[0];
    };
    const language = hass.locale ? hass.locale.language : hass.language;
    const text = textFor(language);
    const percent = (value) => formatNumber(value / 100, language, { style: 'percent' });
    const level = (value, limits) => { const i = limits.findIndex((limit) => value < limit); return i < 0 ? limits.length : i; };

    const pollutants = POLLUTANTS.map((p) => ({ ...p, name: p.name || text[p.text], st: find('sensor', ...p.keys) })).filter((p) => p.st)
      .map((p) => { const value = numberOf(p.st); return { ...p, value, level: value === undefined ? undefined : level(value, p.limits) }; });
    const category = find('sensor', 'aqi_category');
    const index = find('sensor', 'aqi');
    const at = category ? CATEGORIES.indexOf(category.state) : -1;
    const air = { index, category, pollutants, level: at < 0 ? undefined : at, main: find('sensor', 'dominant_pollutant') };
    air.color = at < 0 ? OFF : AIR_COLORS[at];

    const filters = [['hepa', find('sensor', 'hepa_filter_life', 'filter_life')], ['carbon', find('sensor', 'carbon_filter_life')]]
      .filter(([, st]) => st && numberOf(st) !== undefined).map(([key, st]) => ({ name: text[key], st, value: numberOf(st) }));
    const connection = find('sensor', 'connection_status');
    const nameOf = (st) => hass.formatEntityName(st, { type: 'entity' }) || st.attributes.friendly_name || st.entity_id;
    const problems = [];
    if (connection && connection.state === 'disconnected') problems.push({ st: connection, icon: 'mdi:wifi-off', name: text.lost });
    for (const e of own) {
      const st = states[e.entity_id];
      if (!e.entity_id.startsWith('binary_sensor.') || st.attributes.device_class !== 'problem' || !isOn(st)) continue;
      if (e.translation_key === 'filter_replacement') {
        const lowest = Math.min(...filters.map((f) => f.value));
        problems.push({ st, icon: 'mdi:air-filter', name: text.replace, state: filters.length ? put(text.left, percent(lowest)) : '' });
      } else problems.push({ st, icon: 'mdi:alert', name: nameOf(st).replace(/^Fault /, '') });
    }

    const on = isOn(fan);
    const speed = on ? fan.attributes.percentage : undefined;
    const mode = fan.attributes.preset_mode;
    const modeName = (value) => text.modes[value] || hass.formatEntityAttributeValue(fan, 'preset_mode', value);
    return {
      hass, text, language, percent, fan, on, speed, mode, modeName, air, filters, problems, connection,
      name: typeof config.name === 'string' ? config.name : config.name ? hass.formatEntityName(fan, config.name) : fan.attributes.friendly_name || config.entity,
      gone: isGone(fan),
      color: cssColor(config.color) || FAN,
      // Without a speed of its own in auto mode, the mode says more than "on".
      speedText: isGone(fan) || !on ? hass.formatEntityState(fan) : Number.isFinite(speed) ? percent(speed) : mode ? modeName(mode) : hass.formatEntityState(fan),
      oscillation: find('select', 'oscillation_mode', 'oscillation'),
      width: find('number', 'oscillation_angle_span'),
      aim: find('number', 'oscillation_center_angle'),
      night: find('switch', 'night_mode'),
      timer: find('number', 'sleep_timer'),
      monitoring: find('switch', 'continuous_monitoring'),
      updates: find('switch', 'firmware_auto_update'),
      firmware: find('update', 'firmware_update'),
      signal: find('sensor', 'wifi_signal'),
      reconnect: find('button', 'reconnect'),
      humidifier: find('humidifier', 'dyson_humidifier'),
      hardness: find('select', 'water_hardness'),
      cleaning: find('sensor', 'next_cleaning_cycle'),
      cleaningLeft: find('sensor', 'cleaning_time_remaining'),
      ids: own.map((e) => e.entity_id),
    };
  }

  // What the tile can say below its name. Anything else, such as an attribute, is left to Home Assistant.
  const STATE_CONTENT = { speed: 'cSpeed', air_quality: 'air', preset_mode: 'cMode', air_quality_index: 'cIndex', filter_life: 'cFilter', last_changed: 'cChanged' };
  const DEFAULT_CONTENT = ['speed', 'air_quality'];

  function stateContent(d, config) {
    const [problem] = d.problems;
    const airPart = () => (problem ? problem.name : d.air.level === undefined ? undefined : d.text.airs[d.air.level]);
    const parts = { speed: () => d.speedText, air_quality: airPart,
      preset_mode: () => d.mode && d.modeName(d.mode),
      air_quality_index: () => (numberOf(d.air.index) === undefined ? undefined : put(d.text.index, d.air.index.state)),
      filter_life: () => (d.filters.length ? `${d.text.filter} ${d.percent(Math.min(...d.filters.map((f) => f.value)))}` : undefined) };
    if (d.gone) return [d.speedText];
    const chosen = [config.state_content || DEFAULT_CONTENT].flat();
    return chosen.map((key) => (parts[key] ? parts[key]() : { content: key })).filter(Boolean);
  }

  // ---------------------------------------------------------------- the editor form

  // Those of Home Assistant that fit a fan.
  const FEATURES = ['fan-speed', 'fan-preset-modes', 'fan-oscillate', 'fan-direction', 'toggle'];
  const POSITIONS = ['bottom', 'inline'];
  const featuresOf = ({ features, features_position }) => (features ? { features, position: features_position || 'bottom' }
    : { features: [{ type: 'fan-speed', style: 'slider' }], position: features_position || 'inline' });

  function configForm() {
    const text = editorText();
    // Folded sections, with the names and icons of Home Assistant's own tile. "flatten" keeps the options on one level.
    const section = (name, icon, schema) => ({ type: 'expandable', name, icon, flatten: true, schema });
    return {
      schema: [
        { name: 'entity', required: true, selector: { entity: { filter: { domain: 'fan', integration: INTEGRATION } } } },
        section('content', 'mdi:text-short', [
          { name: 'name', selector: { entity_name: {} }, context: { entity: 'entity' } },
          { name: 'icon', selector: { icon: {} }, context: { icon_entity: 'entity' } },
          { name: 'color', selector: { ui_color: { default_color: 'state', include_state: true } } },
          { name: 'hide_state', selector: { boolean: {} } },
          // Home Assistant's own list of state contents has no room for those of the card.
          { name: 'state_content', visible: { field: 'hide_state', operator: 'not_eq', value: true },
            selector: { select: { multiple: true, reorder: true, mode: 'dropdown',
              options: Object.entries(STATE_CONTENT).map(([value, key]) => ({ value, label: text[key] })) } } },
        ]),
        section('interactions', 'mdi:gesture-tap', [
          { name: 'tap_action', selector: { ui_action: {} } },
          { name: 'icon_tap_action', selector: { ui_action: {} } },
          { name: '', type: 'optional_actions', flatten: true, schema: ['hold_action', 'icon_hold_action', 'double_tap_action', 'icon_double_tap_action']
            .map((name) => ({ name, selector: { ui_action: { default_action: 'none' } } })) },
        ]),
      ],
      // Undefined keeps Home Assistant's own, translated label.
      computeLabel: (field) => ({ entity: text.entity, state_content: text.stateContent, hide_state: text.hideState })[field.name],
      computeHelper: (field) => ({ state_content: text.content, tap_action: text.tap, icon_tap_action: text.iconTap })[field.name],
    };
  }

  // ---------------------------------------------------------------- Home Assistant's elements

  // Home Assistant's own cards leave taps, holds and double taps to one shared element.
  function listenForPresses(node, options) {
    customElements.whenDefined('action-handler').then(() => {
      let handler = document.body.querySelector('action-handler');
      if (!handler) document.body.append(handler = el('action-handler'));
      handler.bind(node, options);
    });
  }
  const pressOptions = ({ hold, double_tap }) => ({ hasHold: !!hold, hasDoubleClick: !!double_tap });
  function runPresses(node, actions) {
    node.addEventListener('action', (ev) => {
      ev.stopPropagation();
      const run = actions[ev.detail.action];
      if (run) run();
    });
  }

  // Home Assistant loads its controls on demand, so ask for the tile features that use them.
  let controls;
  function loadControls(entity) {
    if (!controls && window.loadCardHelpers) {
      controls = window.loadCardHelpers().then((helpers) => {
        for (const type of ['fan-speed', 'fan-preset-modes', 'toggle', 'select-options', 'trend-graph']) {
          helpers.createCardElement({ type: 'tile', entity, features: [{ type }] });
        }
      }).catch(() => { controls = undefined; });
    }
  }

  const STYLE = `
    ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
    /* A row has the structure of Home Assistant's own tile: a background that reacts to presses, and on it the
       icon, the name and the controls. */
    .row { position: relative; display: flex; align-items: center; gap: 10px; min-width: 0; --tile-color: var(--color); }
    .background { position: absolute; inset: -4px -8px; border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg)); overflow: hidden;
      -webkit-tap-highlight-color: transparent; --ha-ripple-color: var(--color); --ha-ripple-hover-opacity: .04; --ha-ripple-pressed-opacity: .12; }
    .background[role=button] { cursor: pointer; }
    .background:focus { outline: none; }
    .background:focus-visible { box-shadow: inset 0 0 0 2px var(--color); }
    .content { position: relative; flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 10px;
      pointer-events: none; }
    .symbol { position: relative; display: flex; flex: none; }
    ha-tile-icon { --tile-icon-color: var(--tile-color); position: relative; padding: 6px; margin: -6px; }
    ha-tile-info { position: relative; min-width: 0; }
    [slot=secondary][hidden], .badge[hidden], .row[hidden], .graph[hidden] { display: none; }
    /* The size and place of the badge on Home Assistant's own tile. */
    .badge { position: absolute; top: -3px; inset-inline-end: -3px; width: 16px; height: 16px; border-radius: 50%; background: ${RED}; color: #fff;
      display: flex; align-items: center; justify-content: center; --mdc-icon-size: 12px; }
    /* On the tile, sizes count from the outer edge of the card, whatever the width of the theme's border. */
    ha-card { --border: var(--ha-card-border-width, 1px); justify-content: space-between;
      transition: box-shadow .18s ease-in-out, border-color .18s ease-in-out; }
    ha-card:has(.background:focus-visible) { border-color: var(--color);
      box-shadow: var(--ha-card-box-shadow, 0 0 0 0 transparent), 0 0 0 1px var(--color); }
    ha-card .row { position: static; flex: 1; gap: 0; margin: calc(-1 * var(--border)); }
    ha-card .background { inset: 0; margin: calc(-1 * var(--border)); box-shadow: none; }
    ha-card .content { min-height: var(--row-height, 56px); padding: 0 10px; }
    .features { position: relative; box-sizing: border-box; --feature-color: var(--color); }
    .row > .features { flex: none; width: calc(50% - var(--column-gap, 0px) / 2 - 12px); padding-inline-end: 12px; --feature-height: 36px; }
    ha-card > .features { --side: calc(12px - var(--border)); padding: 0 var(--side) var(--side); margin-top: var(--border); }
    .two-lines.fixed > .row > .features { --feature-height: 42px; }
    .two-lines > .features { --ha-card-feature-column-gap: calc(var(--column-gap, 0px) + 24px);
      --ha-card-feature-divider: 1px solid var(--ha-color-border-neutral-quiet);
      --ha-card-feature-divider-inset: calc(12px + var(--column-gap, 0px) / 2); }
    .error { padding: 16px; color: var(--error-color); }
    /* The pop-up. */
    .page { display: flex; flex-direction: column; gap: 12px; }
    .page.lines { gap: 6px; }
    .page.lines h3:not(:first-child) { margin-top: 14px; }
    .control { position: relative; flex: none; width: calc(50% - 4px); }
    .value { position: relative; flex: none; max-width: 60%; font-size: 14px; color: var(--secondary-text-color); pointer-events: none; }
    h3 { margin: 4px 0 0; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--secondary-text-color); }
    hr { width: 100%; border: 0; border-top: 1px solid var(--divider-color); margin: 4px 0; }
    .arrow { position: relative; flex: none; color: var(--secondary-text-color); pointer-events: none; }
    .arrow:dir(rtl) { transform: scaleX(-1); }
    .graph { position: relative; flex: none; width: calc(50% - 38px); pointer-events: none; --feature-height: 36px; --feature-color: var(--color); }
    .graph.big { display: block; width: 100%; height: 96px; --feature-height: 96px; }
    ha-control-slider, ha-control-select, ha-control-select-menu, ha-control-switch { display: block; width: 100%; }
    ha-control-slider { --control-slider-color: var(--color); --control-slider-background: var(--color); --control-slider-background-opacity: .2;
      --control-slider-thickness: 36px; --control-slider-border-radius: 12px; }
    ha-control-select { --control-select-color: var(--color); --control-select-thickness: 36px; --control-select-border-radius: 12px;
      --control-select-button-border-radius: 12px; --control-select-padding: 0; --mdc-icon-size: 18px; font-size: 13px; font-weight: 500; }
    ha-control-select-menu { height: 36px; line-height: 1.2; --control-select-menu-height: 36px; --control-select-menu-border-radius: 12px;
      --control-select-menu-focus-color: var(--color); }
    ha-control-switch { --control-switch-on-color: var(--color); --control-switch-off-color: var(--color); --control-switch-thickness: 36px;
      --control-switch-border-radius: 12px; --control-switch-padding: 0px; --mdc-icon-size: 20px; }
    ha-control-button { width: 100%; height: 36px; --control-button-border-radius: 12px; --control-button-background-color: var(--color); --control-button-icon-color: var(--color); }
    .bar { height: 36px; border-radius: 12px; overflow: hidden; position: relative; }
    .bar::before { content: ''; position: absolute; inset: 0; background: var(--color); opacity: .2; }
    .bar div { position: relative; height: 100%; background: var(--color); }
    /* The value while dragging, with the look of the slider's own one. */
    .bubble { position: fixed; inset: auto; margin: 0; border: 0; padding: .2em .4em; pointer-events: none; user-select: none;
      transform: translate(-50%, -100%); font-size: 14px; line-height: normal; white-space: nowrap; border-radius: 12px;
      color: var(--primary-text-color); background: var(--clear-background-color, var(--card-background-color));
      box-shadow: 0 2px 5px rgba(0, 0, 0, .2); }
  `;

  const EDITOR_STYLE = `
    :host { display: flex; flex-direction: column; gap: 24px; }
    ha-form { display: block; }
    ha-form[hidden] { display: none; }
    .content { display: flex; flex-direction: column; gap: 24px; padding: 12px; }
    ha-expansion-panel { --expansion-panel-content-padding: 0; --ha-card-border-radius: var(--ha-border-radius-md); }
    ha-icon { color: var(--secondary-text-color); }
  `;

  // On a phone always the full height, like Home Assistant's own details.
  const DIALOG_STYLE = `
    ha-adaptive-dialog { --ha-bottom-sheet-height: calc(100dvh - max(var(--safe-area-inset-top), 48px));
      --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height); }
    ha-adaptive-dialog.details { --dialog-content-padding: 0; }
    ha-more-info-info { flex: 1; min-width: 0; }
  `;

  // ---------------------------------------------------------------- controls of the pop-up

  // A control shows the chosen value until the Dyson has reported it, for a few seconds at most.
  class Control {
    constructor(onChange) {
      this.onChange = onChange;
      this.root = el('div', 'control');
    }

    choose(value) {
      this.held = value;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { this.held = undefined; if (this.last) this.update(this.last); }, 4000);
      this.onChange(value);
      if (this.last) this.update(this.last);
    }

    update(v) {
      this.last = v;
      if (this.held !== undefined && this.held === v.value) this.held = undefined;
      this.node.disabled = !!v.gone;
      this.node.label = v.name;
      this.node.ariaLabel = v.name;
      this.show(this.held === undefined ? v.value : this.held, v);
    }
  }

  // Home Assistant's slider. A scrolling area, like that of a pop-up, cuts off the slider's own bubble with the value,
  // so this one is a popover, which is drawn above everything.
  class Slider extends Control {
    constructor(onChange, format) {
      super(onChange);
      this.format = format;
      this.node = el('ha-control-slider', '', { tooltipMode: 'never' });
      this.bubble = el('div', 'bubble', { popover: 'manual', ariaHidden: 'true' });
      this.root.append(this.node, this.bubble);
      this.node.addEventListener('slider-moved', (ev) => {
        const { value } = ev.detail;
        this.moving = value !== undefined;
        if (this.moving) this._showBubble(value);
        else {
          this._hideBubble();
          // Nothing chosen: the movement was canceled.
          queueMicrotask(() => { if (!this.moving && this.last) this.update(this.last); });
        }
      });
      this.node.addEventListener('value-changed', (ev) => {
        this.moving = false;
        this._hideBubble();
        const value = Number(ev.detail.value);
        if (Number.isFinite(value)) this.choose(value);
      });
    }

    _showBubble(value) {
      if (!this.root.isConnected) return;
      const { min, max } = this.node;
      const box = this.node.getBoundingClientRect();
      const handle = box.height / 4 + 4;
      const part = (clamp(value, min, max) - min) / (max - min);
      const x = handle / 2 + (getComputedStyle(this.root).direction === 'rtl' ? 1 - part : part) * (box.width - handle);
      this.bubble.style.left = `${box.left + x}px`;
      this.bubble.style.top = `${box.top - 4}px`;
      this.bubble.textContent = this.format(Math.round(value));
      if (!this.bubble.matches(':popover-open')) this.bubble.showPopover();
    }

    _hideBubble() { if (this.bubble.matches(':popover-open')) this.bubble.hidePopover(); }

    show(value, { min, max, step }) {
      Object.assign(this.node, { min, max, step, showHandle: value !== undefined });
      if (!this.moving) this.node.value = value;
    }
  }

  class Switch extends Control {
    constructor(onChange, iconOn, iconOff) {
      super(onChange);
      this.node = el('ha-control-switch');
      this.node.append(el('ha-icon', '', { slot: 'icon-on', icon: iconOn }), el('ha-icon', '', { slot: 'icon-off', icon: iconOff }));
      this.node.addEventListener('change', () => this.choose(this.node.checked));
      this.root.append(this.node);
    }

    show(value) { this.node.checked = !!value; }
  }

  // A few choices next to each other: { value, label, icon }.
  class Choice extends Control {
    constructor(onChange) {
      super(onChange);
      this.node = el('ha-control-select');
      this.node.addEventListener('value-changed', (ev) => { if (ev.detail.value !== undefined) this.choose(ev.detail.value); });
      this.root.append(this.node);
    }

    show(value, { options }) {
      const key = JSON.stringify(options);
      if (key !== this.key) {
        this.key = key;
        // Home Assistant puts the label below the icon, which needs more height, so both go in as the icon.
        this.node.options = options.map(({ icon, label, value: id }) => {
          const both = el('span');
          both.style.cssText = 'display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%;';
          both.append(...(icon ? [el('ha-icon', '', { icon })] : []), label);
          return { value: id, ariaLabel: label, icon: both };
        });
      }
      this.node.value = value;
    }
  }

  // Many choices as a drop-down.
  class Menu extends Control {
    constructor(onChange) {
      super(onChange);
      this.node = el('ha-control-select-menu', '', { showArrow: true, hideLabel: true });
      this.node.addEventListener('wa-select', (ev) => this.choose(ev.detail.item.value));
      this.root.append(this.node);
    }

    show(value, { options }) {
      // Only if they have changed, to leave an open menu alone.
      const key = JSON.stringify(options);
      if (key !== this.key) {
        this.key = key;
        this.node.options = options;
      }
      this.node.value = value;
    }
  }

  class Bar {
    constructor() {
      this.root = el('div', 'control bar');
      this.root.append(this.fill = el('div'));
    }

    update({ value }) { this.fill.style.width = `${clamp(value || 0, 0, 100)}%`; }
  }

  // Home Assistant's graph of the last 24 hours, from its own tile.
  class Graph {
    constructor(big) { this.root = el('hui-card-features', `graph${big ? ' big' : ''}`, { position: 'inline', features: [{ type: 'trend-graph', hours_to_show: 24 }] }); }

    update({ hass, id }) {
      this.root.hidden = isGone(hass.states[id]);
      this.root.hass = hass;
      if (!this.root.context || this.root.context.entity_id !== id) this.root.context = { entity_id: id };
    }
  }

  // ---------------------------------------------------------------- one row

  // Icon, name with state, and controls. The elements stay in place and only their values change, so an update never
  // interrupts a finger on a slider. Without an icon it is a line of a page with settings.
  let rows = 0;
  class Row {
    constructor({ onIcon, onInfo = {}, control, arrow, plain }) {
      this.root = el('div', 'row');
      const id = `info-${rows += 1}`;
      const used = Object.values(onInfo).some(Boolean);
      this.background = el('div', 'background');
      this.background.append(el('ha-ripple', '', { disabled: !used }));
      if (used) {
        this.background.setAttribute('role', 'button');
        this.background.setAttribute('aria-labelledby', id);
        this.background.tabIndex = 0;
        runPresses(this.background, onInfo);
      }
      listenForPresses(this.background, { ...pressOptions(onInfo), disabled: !used });
      const info = el('ha-tile-info', '', { id });
      info.append(this.name = el('span', 'name', { slot: 'primary' }), this.state = el('span', 'state', { slot: 'secondary' }));
      const content = el('div', 'content');
      if (!plain) {
        const active = !!onIcon && Object.values(onIcon).some(Boolean);
        this.icon = el('ha-tile-icon', '', { interactive: active, actionHandlerOptions: pressOptions(onIcon || {}) });
        if (active) this.icon.style.pointerEvents = 'auto';
        runPresses(this.icon, onIcon || {});
        this.icon.append(this.symbol = el('ha-state-icon', '', { slot: 'icon' }));
        this.badge = el('div', 'badge', { hidden: true });
        this.badge.append(el('ha-icon', '', { icon: 'mdi:exclamation-thick' }));
        const box = el('div', 'symbol');
        box.append(this.icon, this.badge);
        content.append(box);
      }
      content.append(info);
      this.root.append(this.background, content);
      this.control = control;
      if (control) this.root.append(control.root);
      if (arrow) this.root.append(el('ha-icon', 'arrow', { icon: 'mdi:chevron-right' }));
    }

    // Several parts. A part that is no text is for Home Assistant's own state display, which also keeps times up to date.
    _showState(parts, entity, hass) {
      const old = [...this.state.children];
      this.state.replaceChildren(...parts.flatMap((part, i) => {
        const node = typeof part === 'string' ? part
          : Object.assign(old.find((n) => n.content === part.content) || el('state-display'), { content: part.content, stateObj: entity, hass });
        return i ? [' · ', node] : [node];
      }));
    }

    update(v) {
      this.root.hidden = !!v.hidden;
      this.root.style.setProperty('--color', v.color);
      this.name.textContent = v.name;
      const parts = [v.state].flat().filter(Boolean);
      this.state.hidden = !parts.length;
      this._showState(parts, v.entity, v.hass);
      if (this.icon) {
        this.symbol.icon = v.icon;
        this.symbol.stateObj = v.entity;
        this.symbol.hass = v.hass;
        this.icon.accessibleLabel = v.iconLabel || v.name;
        this.badge.hidden = !v.badge;
      }
      if (this.control) this.control.update({ name: v.name, hass: v.hass, ...v.control });
      if (v.value !== undefined) {
        if (!this.value) this.root.append(this.value = el('div', 'value'));
        this.value.textContent = v.value;
      }
    }
  }

  // ---------------------------------------------------------------- the pop-up

  // Opened through Home Assistant's dialog manager. Its pages are views inside the same dialog, with an arrow back.
  class DysonDialog extends HTMLElement {
    constructor() {
      super();
      this.dialogNext = true;
      this.params = undefined;
    }

    connectedCallback() {
      if (this._dialog || !this.params) return;
      const { tile } = this.params;
      this._views = [];
      this._dialog = el('ha-adaptive-dialog', '', { width: 'medium' });
      this._dialog.addEventListener('closed', (ev) => {
        if (ev.target !== this._dialog) return;
        this._closed();
        this.remove();
      });
      this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: STYLE + DIALOG_STYLE }), this._dialog);
      tile.onDyson = (d) => this._update(d);
      this._d = tile.dyson;
      this._openPage(this._mainPage(this._d), () => this._d.name);
      this._dialog.open = true;
    }

    disconnectedCallback() {
      if (this.params) this.params.tile.onDyson = undefined;
      this._closed();
    }

    // -------------------------------------------------------------- pages

    // A page is a list of rows; each has a root and an update(d).
    _row(options, read) {
      const row = new Row(options);
      return { root: row.root, update: (d) => row.update({ hass: d.hass, color: d.color, ...read(d) }) };
    }

    _title(text) { return { root: el('h3', '', { textContent: text }) }; }

    // Leads to another page.
    _link(title, open, read, control) {
      return this._row({ arrow: true, control, onInfo: { tap: () => this._openPage(open(this._d), () => title) } }, read);
    }

    _line(id, control, read) {
      return this._row({ plain: true, control, onInfo: { tap: () => this._openDetails(id) } }, read);
    }

    _switchLine(st, key, iconOn, iconOff, name, color) {
      const id = st.entity_id;
      return this._line(id, new Switch((on) => this._call(id.split('.')[0], on ? 'turn_on' : 'turn_off', { entity_id: id }), iconOn, iconOff),
        (d) => ({ name, ...(color && { color }), control: { value: isOn(d[key]), gone: isGone(d[key]) } }));
    }

    _numberLine(st, key, name) {
      const id = st.entity_id;
      const unit = st.attributes.unit_of_measurement || '';
      const format = (value) => `${formatNumber(value, this._d.language)}${unit === '°' ? '' : ' '}${unit}`;
      return this._line(id, new Slider((value) => this._call('number', 'set_value', { entity_id: id, value }), format), (d) => {
        const { min, max, step } = d[key].attributes;
        const value = numberOf(d[key]);
        return { name, state: value === undefined ? undefined : format(value), control: { value, min, max, step, gone: isGone(d[key]) } };
      });
    }

    _speedRow() {
      const id = this._d.fan.entity_id;
      const slider = new Slider((value) => this._call('fan', 'set_percentage', { entity_id: id, percentage: value }), (value) => this._d.percent(value));
      return this._row({ control: slider, onInfo: { tap: () => this._openDetails(id) }, onIcon: { tap: () => this.params.tile.toggle() } }, (d) => ({
        name: d.text.cSpeed, entity: d.fan, icon: this.params.config.icon, color: d.on ? d.color : OFF,
        state: d.on && !d.gone && d.speedText !== d.hass.formatEntityState(d.fan) ? [d.hass.formatEntityState(d.fan), d.speedText] : d.speedText,
        control: { value: d.speed || undefined, min: 0, max: 100, step: d.fan.attributes.percentage_step || 1, gone: d.gone },
      }));
    }

    _modeRow() {
      const id = this._d.fan.entity_id;
      const icons = { auto: 'mdi:fan-auto', manual: 'mdi:hand-back-right-outline', heat: 'mdi:heat-wave' };
      const choice = new Choice((value) => this._call('fan', 'set_preset_mode', { entity_id: id, preset_mode: value }));
      return this._row({ control: choice }, (d) => ({
        name: d.text.mode, icon: icons[d.mode] || 'mdi:fan', color: d.on ? d.color : OFF,
        control: { value: d.mode, gone: d.gone, options: d.fan.attributes.preset_modes.map((value) => ({ value, label: d.modeName(value), icon: icons[value] })) },
      }));
    }

    // Home Assistant has on and off in the fan and the angle in a list of its own. Here they are one menu.
    _oscillationRow() {
      const { fan, oscillation } = this._d;
      const id = fan.entity_id;
      const inList = !!oscillation && oscillation.attributes.options.includes('off');
      const isMoving = (d) => (inList ? d.oscillation.state !== 'off' : d.fan.attributes.oscillating === true);
      const oscillate = (oscillating) => this._call('fan', 'oscillate', { entity_id: id, oscillating });
      const onIcon = { tap: () => oscillate(!isMoving(this._d)) };
      const base = (d) => ({ name: d.text.oscillation, icon: 'mdi:arrow-oscillating', color: isMoving(d) ? d.color : OFF });
      if (!oscillation) {
        return this._row({ onIcon, control: new Switch(oscillate, 'mdi:arrow-oscillating', 'mdi:arrow-oscillating-off') },
          (d) => ({ ...base(d), control: { value: isMoving(d), gone: d.gone } }));
      }
      const menu = new Menu((value) => {
        if (value === 'off' && !inList) oscillate(false);
        else this._call('select', 'select_option', { entity_id: oscillation.entity_id, option: value });
      });
      return this._row({ onIcon, control: menu }, (d) => {
        const { state, attributes } = d.oscillation;
        const label = (value) => (value === 'off' ? d.text.off : d.text.states[value] || d.hass.formatEntityState(d.oscillation, value));
        // "Custom" is only what the sliders have set, not something to choose.
        const values = [...(inList ? [] : ['off']), ...attributes.options.filter((o) => o !== 'custom' || state === 'custom')];
        return { ...base(d), control: { value: isMoving(d) ? state : 'off', gone: d.gone || isGone(d.oscillation), options: values.map((value) => ({ value, label: label(value) })) } };
      });
    }

    _mainPage(d) {
      const { text } = d;
      const has = (flag) => (d.fan.attributes.supported_features & flag) !== 0;
      const SPEED = 1; const OSCILLATE = 2; const DIRECTION = 4; const PRESET = 8;
      // One row for each problem that can come up while the pop-up is open.
      const problems = [0, 1, 2].map((i) => this._row({ onInfo: { tap: () => this._openDetails(this._d.problems[i].st.entity_id) } },
        (now) => { const p = now.problems[i]; return p ? { name: p.name, state: p.state, icon: p.icon, color: RED } : { name: '', hidden: true }; }));
      const links = [];
      if (d.air.category || d.air.pollutants.length) {
        links.push(this._link(text.air, (now) => this._airPage(now), (now) => ({
          name: now.air.level === undefined ? text.air : text.airs[now.air.level], icon: 'mdi:air-filter', color: now.air.color,
          state: numberOf(now.air.index) === undefined ? undefined : put(text.index, now.air.index.state),
          control: { id: d.air.index && d.air.index.entity_id },
        }), d.air.index && new Graph()));
      }
      if (d.aim || d.width || has(DIRECTION)) {
        links.push(this._link(text.airflow, (now) => this._airflowPage(now, has(DIRECTION)), (now) => ({
          name: text.airflow, icon: 'mdi:weather-windy', color: now.on ? now.color : OFF,
          state: now.gone ? undefined : [has(DIRECTION) && text[now.fan.attributes.direction === 'reverse' ? 'back' : 'front'], numberOf(now.aim) !== undefined && `${text.aim} ${now.aim.state}°`],
        })));
      }
      if (d.humidifier) {
        links.push(this._link(text.humidifier, (now) => this._humidifierPage(now), (now) => ({
          name: text.humidifier, entity: now.humidifier, icon: isOn(now.humidifier) ? 'mdi:air-humidifier' : 'mdi:air-humidifier-off', color: isOn(now.humidifier) ? WATER : OFF,
          state: [now.hass.formatEntityState(now.humidifier), isOn(now.humidifier) && now.percent(now.humidifier.attributes.humidity)],
        })));
      }
      links.push(this._link(text.settings, (now) => this._settingsPage(now), (now) => ({
        name: text.settings, icon: 'mdi:cog-outline', color: 'var(--secondary-text-color)',
        state: [isOn(now.night) && text.nightMode, numberOf(now.timer) > 0 && `${text.timer} ${now.hass.formatEntityState(now.timer)}`,
          now.filters.length && `${text.filter} ${now.percent(Math.min(...now.filters.map((f) => f.value)))}`],
      })));
      return { rows: [...problems, has(SPEED) && this._speedRow(), has(PRESET) && this._modeRow(), (has(OSCILLATE) || d.oscillation) && this._oscillationRow(),
        { root: el('hr') }, ...links].filter(Boolean) };
    }

    _airPage(d) {
      const { text } = d;
      const list = [];
      if (d.air.category) {
        list.push(this._row({ onInfo: { tap: () => this._openDetails((d.air.index || d.air.category).entity_id) } }, (now) => ({
          name: now.air.level === undefined ? text.air : text.quality[now.air.level], icon: 'mdi:air-filter', color: now.air.color,
          state: [numberOf(now.air.index) !== undefined && put(text.index, now.air.index.state), isKnown(now.air.main) && put(text.mostly, now.air.main.state)],
        })));
      }
      if (d.air.index) {
        const graph = new Graph(true);
        list.push({ root: graph.root, update: (now) => { graph.root.style.setProperty('--color', now.air.color); graph.update({ hass: now.hass, id: d.air.index.entity_id }); } });
      }
      if (d.air.pollutants.length) {
        list.push(this._title(text.pollutants), ...d.air.pollutants.map(({ id, st }) => this._row(
          { control: new Graph(), onInfo: { tap: () => this._openDetails(st.entity_id) } },
          (now) => {
            const p = now.air.pollutants.find((one) => one.id === id) || { st };
            return { name: p.name, icon: p.icon, color: p.level === undefined ? OFF : AIR_COLORS[p.level],
              state: [now.hass.formatEntityState(p.st), p.level !== undefined && text.quality[p.level]], control: { id: st.entity_id } };
          },
        )));
      }
      return { rows: list };
    }

    _airflowPage(d, hasDirection) {
      const id = d.fan.entity_id;
      const direction = hasDirection && this._line(id, new Choice((value) => this._call('fan', 'set_direction', { entity_id: id, direction: value })), (now) => ({
        name: now.text.direction,
        control: { value: now.fan.attributes.direction, gone: now.gone,
          options: [{ value: 'forward', label: now.text.front, icon: 'mdi:arrow-down' }, { value: 'reverse', label: now.text.back, icon: 'mdi:arrow-up' }] },
      }));
      return { lines: true, rows: [direction, d.aim && this._numberLine(d.aim, 'aim', d.text.aim), d.width && this._numberLine(d.width, 'width', d.text.width)].filter(Boolean) };
    }

    _humidifierPage(d) {
      const { text, humidifier } = d;
      const id = humidifier.entity_id;
      const list = [this._switchLine(humidifier, 'humidifier', 'mdi:air-humidifier', 'mdi:air-humidifier-off', text.humidifier, WATER)];
      if ((humidifier.attributes.available_modes || []).length) {
        const icons = { auto: 'mdi:water-sync', normal: 'mdi:hand-back-right-outline' };
        list.push(this._line(id, new Choice((mode) => this._call('humidifier', 'set_mode', { entity_id: id, mode })), (now) => ({
          name: text.mode, color: WATER,
          control: { value: now.humidifier.attributes.mode, gone: !isOn(now.humidifier),
            options: [...humidifier.attributes.available_modes].sort().map((value) => ({ value, icon: icons[value],
              label: text.modes[value] || now.hass.formatEntityAttributeValue(now.humidifier, 'mode', value) })) },
        })));
      }
      list.push(this._line(id, new Slider((humidity) => this._call('humidifier', 'set_humidity', { entity_id: id, humidity }), (value) => this._d.percent(value)), (now) => {
        const { humidity, min_humidity: min, max_humidity: max, target_humidity_step: step } = now.humidifier.attributes;
        return { name: text.target, color: WATER, state: humidity ? now.percent(humidity) : undefined,
          // The Dyson knows steps of 10 %.
          control: { value: humidity, min, max, step: step || 10, gone: isGone(now.humidifier) } };
      }));
      if (d.hardness) {
        const select = d.hardness.entity_id;
        list.push(this._line(select, new Menu((option) => this._call('select', 'select_option', { entity_id: select, option })), (now) => ({
          name: text.hardness, color: WATER,
          control: { value: now.hardness.state, gone: isGone(now.hardness), options: now.hardness.attributes.options.map((value) => ({ value, label: text.waters[value.toLowerCase()] || now.hass.formatEntityState(now.hardness, value) })) },
        })));
      }
      if (d.cleaning) {
        list.push(this._line(d.cleaning.entity_id, undefined, (now) => {
          const hours = numberOf(now.cleaning);
          const inDays = () => new Intl.RelativeTimeFormat(now.language, { numeric: 'auto' }).format(Math.round(hours / 24), 'day');
          return { name: text.cleaning, value: hours >= 48 ? inDays() : now.hass.formatEntityState(now.cleaning) };
        }));
      }
      // Before a cleaning, the Dyson reports how long it will take. That is no time left yet.
      if (d.cleaningLeft) {
        list.push(this._line(d.cleaningLeft.entity_id, undefined, (now) => ({ name: text.cleaningLeft, hidden: !numberOf(now.cleaningLeft) || numberOf(now.cleaning) > 0, value: now.hass.formatEntityState(now.cleaningLeft) })));
      }
      return { lines: true, rows: list };
    }

    _settingsPage(d) {
      const { text } = d;
      const list = [];
      const night = [];
      if (d.night) night.push(this._switchLine(d.night, 'night', 'mdi:weather-night', 'mdi:white-balance-sunny', text.nightMode));
      if (d.timer) {
        const id = d.timer.entity_id;
        night.push(this._line(id, new Menu((value) => this._call('number', 'set_value', { entity_id: id, value: Number(value) })), (now) => {
          const left = numberOf(now.timer) || 0;
          const unit = (value, name) => formatNumber(value, now.language, { style: 'unit', unit: name, unitDisplay: 'short' });
          const length = (minutes) => [minutes >= 60 && unit(Math.floor(minutes / 60), 'hour'), minutes % 60 && unit(minutes % 60, 'minute')].filter(Boolean).join(' ');
          // While it runs, the time that is left is one more entry.
          const times = [...new Set([15, 30, 60, 120, 240, 480, ...(left ? [left] : [])])].sort((a, b) => a - b);
          return { name: text.timer, control: { value: String(left), gone: isGone(now.timer), options: [{ value: '0', label: text.off },
            ...times.map((minutes) => ({ value: String(minutes), label: length(minutes) }))] } };
        }));
      }
      if (night.length) list.push(this._title(text.night), ...night);
      list.push(this._title(text.device));
      d.filters.forEach((filter, i) => list.push(this._line(filter.st.entity_id, new Bar(), (now) => {
        const { name, value } = now.filters[i] || filter;
        return { name, state: now.percent(value), color: value < 10 ? RED : value < 25 ? AIR_COLORS[2] : AIR_COLORS[0], control: { value } };
      })));
      if (d.monitoring) list.push(this._switchLine(d.monitoring, 'monitoring', 'mdi:eye', 'mdi:eye-off', text.monitoring));
      if (d.updates) list.push(this._switchLine(d.updates, 'updates', 'mdi:autorenew', 'mdi:autorenew-off', text.updates));
      if (d.firmware) list.push(this._line(d.firmware.entity_id, undefined, (now) => ({ name: text.firmware, value: isOn(now.firmware) ? text.update : isKnown(now.firmware) ? text.upToDate : now.hass.formatEntityState(now.firmware) })));
      if (d.connection) {
        list.push(this._line(d.connection.entity_id, undefined, (now) => ({ name: text.connection,
          value: [now.connection.state === 'disconnected' ? text.lost : text.states[now.connection.state] || now.hass.formatEntityState(now.connection), isKnown(now.signal) && now.hass.formatEntityState(now.signal)].filter(Boolean).join(' · ') })));
      }
      if (d.reconnect) {
        const button = el('ha-control-button', '', { label: text.reconnect, onclick: () => this._call('button', 'press', { entity_id: d.reconnect.entity_id }) });
        button.append(el('ha-icon', '', { icon: 'mdi:refresh' }));
        const root = el('div', 'control');
        root.append(button);
        list.push(this._row({ plain: true, control: { root, update: ({ gone }) => { button.disabled = gone; } } }, (now) => ({ name: text.reconnect, control: { gone: isGone(now.reconnect) } })));
      }
      return { lines: true, rows: list };
    }

    // -------------------------------------------------------------- views

    _push(view) {
      const below = this._views[this._views.length - 1];
      if (below) {
        below.scrolled = this._scrolled();
        for (const node of below.nodes) node.style.display = 'none';
        const arrow = el('ha-icon-button-prev', '', { slot: 'headerNavigationIcon' });
        arrow.addEventListener('click', () => this._goBack());
        view.nodes.push(arrow);
      }
      this._views.push(view);
      this._dialog.append(...view.nodes);
      this._showTop();
      view.update(this._d);
    }

    _openPage({ rows: list, lines }, title) {
      const root = el('div', `page${lines ? ' lines' : ''}`);
      root.append(...list.map((row) => row.root));
      this._push({ title, nodes: [root], update: (d) => { for (const row of list) if (row.update) row.update(d); } });
    }

    // Home Assistant's own details of one entity, with its history.
    _openDetails(entityId) {
      const { hass } = this._d;
      const content = el('ha-more-info-info', '', { hass, entityId });
      const name = hass.formatEntityName(hass.states[entityId], { type: 'entity' }) || this._d.name;
      this._push({ title: () => name, details: true, nodes: [content], update: (d) => { content.hass = d.hass; } });
      if (!hass.user || !hass.user.is_admin) { content.entry = null; return; }
      hass.callWS({ type: 'config/entity_registry/get', entity_id: entityId })
        .then((entry) => { content.entry = entry; }, () => { content.entry = null; });
    }

    _goBack() {
      for (const node of this._views.pop().nodes) node.remove();
      this._showTop();
    }

    _showTop() {
      const { title, nodes, details, scrolled = [] } = this._views[this._views.length - 1];
      for (const node of nodes) node.style.display = '';
      this._dialog.headerTitle = title();
      this._dialog.flexContent = !!details;
      this._dialog.classList.toggle('details', !!details);
      for (const [node, top] of scrolled) node.scrollTop = top;
    }

    // The scrolling area belongs to Home Assistant's dialog, around our content.
    _scrolled() {
      const found = [];
      for (let node = this._dialog.firstChild; node; node = node.assignedSlot || node.parentNode || node.host) {
        if (node.scrollTop) found.push([node, node.scrollTop]);
      }
      return found;
    }

    _update(d) {
      this._d = d;
      for (const view of this._views) view.update(d);
    }

    _call(domain, service, data) { this.params.tile.call(domain, service, data); }

    _closed() {
      if (this._told) return;
      this._told = true;
      this.dispatchEvent(new CustomEvent('dialog-closed', { detail: { dialog: this.localName }, bubbles: true, composed: true }));
    }

    closeDialog() {
      if (this._dialog) this._dialog.open = false;
      return true;
    }

    // card-mod calls these on every dialog, because Home Assistant's own ones have them.
    requestUpdate() {}

    get updateComplete() { return Promise.resolve(true); }
  }

  // ---------------------------------------------------------------- the tile

  class DysonTile extends HTMLElement {
    static getConfigElement() { return el('dyson-tile-editor'); }

    static getStubConfig(hass) {
      const fan = Object.values(hass.entities).find((e) => e.platform === INTEGRATION && e.entity_id.startsWith('fan.'));
      return { entity: fan ? fan.entity_id : '' };
    }

    setConfig(config) {
      if (!config || typeof config.entity !== 'string' || !config.entity.startsWith('fan.')) {
        throw new Error('Set entity to a Dyson fan, for example fan.living_room');
      }
      const { features, features_position: position } = config;
      if (features && !Array.isArray(features)) throw new Error('Set features to a list');
      if (position && !POSITIONS.includes(position)) throw new Error(`Set features_position to ${POSITIONS.join(' or ')}`);
      this._config = config;
      this._row = undefined;
      this._update();
    }

    set hass(hass) {
      const old = this._hass;
      this._hass = hass;
      for (const node of this._features || []) node.hass = hass;
      // Of all states, only those of this Dyson matter.
      if (old && this.dyson && this.dyson.ids && old.entities === hass.entities && old.localize === hass.localize && old.locale === hass.locale
        && old.formatEntityState === hass.formatEntityState && !this.dyson.ids.some((id) => old.states[id] !== hass.states[id])) return;
      this._update();
    }

    get hass() { return this._hass; }

    // Set by the dashboard: "grid" in a section, where a card has a fixed number of rows.
    set layout(layout) {
      if (layout === this._place) return;
      this._place = layout;
      this._row = undefined;
      this._update();
    }

    get layout() { return this._place; }

    // As on Home Assistant's own tile: inline puts the first feature next to the name and the others below, in two columns.
    get _layout() {
      const { features, position } = featuresOf(this._config || {});
      if (position !== 'inline') return { inline: [], below: features, columns: 1 };
      const below = features.slice(1);
      return { inline: features.slice(0, 1), below, columns: clamp(below.length, 1, 2) };
    }

    getCardSize() { return 1 + Math.ceil(this._layout.below.length / this._layout.columns); }

    getGridOptions() {
      const size = this.getCardSize();
      return { columns: this._layout.inline.length ? 12 : 6, rows: size, min_columns: 6, min_rows: size };
    }

    call(domain, service, data) {
      this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
      this._hass.callService(domain, service, data);
    }

    toggle() { this.call('fan', this.dyson.on ? 'turn_off' : 'turn_on', { entity_id: this._config.entity }); }

    _update() {
      if (!this._config || !this._hass) return;
      const d = this.dyson = readDyson(this._hass, this._config);
      loadControls(this._config.entity);
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      if (d.error) {
        const card = el('ha-card');
        card.append(el('div', 'error', { textContent: d.error }));
        this._row = undefined;
        this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), card);
        return;
      }
      if (!this._row) this._build();
      this._row.update({
        hass: this._hass, entity: d.fan, name: d.name, icon: this._config.icon, color: d.on ? d.color : OFF,
        iconLabel: this._hass.localize('ui.card.tile.icon_toggle', { name: d.name }) || d.name,
        state: this._config.hide_state ? undefined : stateContent(d, this._config),
        badge: !d.gone && d.problems.length > 0,
      });
      // For the frame of the card and the features below the row.
      this._card.style.setProperty('--color', d.on ? d.color : OFF);
      if (this.onDyson) this.onDyson(d);
    }

    _build() {
      // Home Assistant runs the actions. Undefined if there is nothing to do.
      const run = (prefix, action, ours) => {
        const config = this._config[`${prefix}${action}_action`];
        if (!config) return ours;
        if (config.action === 'none') return undefined;
        const detail = { config: { entity: this._config.entity, [`${action}_action`]: config }, action };
        return () => this.dispatchEvent(new CustomEvent('hass-action', { detail, bubbles: true, composed: true }));
      };
      const presses = (prefix, tap) => ({ tap: run(prefix, 'tap', tap), hold: run(prefix, 'hold'), double_tap: run(prefix, 'double_tap') });
      this._row = new Row({ onInfo: presses('', () => this._open()), onIcon: presses('icon_', () => this.toggle()) });
      const card = this._card = el('ha-card');
      card.append(this._row.root);
      const { inline, below, columns } = this._layout;
      card.classList.toggle('two-lines', inline.length > 0 && below.length > 0);
      card.classList.toggle('fixed', this._place === 'grid' && (this._config.grid_options || {}).rows !== 'auto');
      this._features = [];
      if (inline.length) this._row.root.append(this._featureList(inline, 'inline'));
      if (below.length) card.append(this._featureList(below, 'bottom', columns));
      this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), card);
    }

    // Home Assistant's own list of features, as in its tile.
    _featureList(features, position, columns = 1) {
      const list = el('hui-card-features', 'features', { hass: this._hass, context: { entity_id: this._config.entity }, color: this._config.color, position, columns, features });
      this._features.push(list);
      return list;
    }

    _open() {
      this.dispatchEvent(new CustomEvent('show-dialog', {
        detail: { dialogTag: 'dyson-tile-dialog', dialogImport: () => customElements.whenDefined('dyson-tile-dialog'), dialogParams: { tile: this, config: this._config } },
        bubbles: true,
        composed: true,
      }));
    }
  }

  // ---------------------------------------------------------------- the editor

  // The form of the card, with Home Assistant's own list of features as the last section, as in the editor of its tile.
  class DysonTileEditor extends HTMLElement {
    setConfig(config) {
      this._config = config;
      this._update();
    }

    set hass(hass) {
      this._hass = hass;
      this._update();
    }

    _change(config) {
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
    }

    _changeFeatures(change) {
      const { features, position } = featuresOf(this._config);
      this._change({ ...this._config, features, features_position: position, ...change });
    }

    // From 2027.1 on, the list of features is an official field of a form. Before, it is an element that comes
    // with the editor of Home Assistant's own tile.
    _buildList() {
      const [year, month] = this._hass.config.version.split('.').map(Number);
      if (year > 2027 || (year === 2027 && month >= 1)) {
        return this._form([{ name: 'features', selector: { ui_card_features: { types: FEATURES } }, context: { entity_id: 'entity' } }],
          ({ features = [] }) => this._changeFeatures({ features }));
      }
      if (!customElements.get('hui-card-features-editor')) {
        window.loadCardHelpers().then(({ createCardElement }) => createCardElement({ type: 'tile', entity: this._config.entity })
          .constructor.getConfigElement()).catch(() => {});
      }
      const list = el('hui-card-features-editor', '', { featuresTypes: FEATURES });
      list.addEventListener('features-changed', (ev) => {
        ev.stopPropagation();
        this._changeFeatures({ features: ev.detail.features });
      });
      // The pencil of a feature that has options of its own: Home Assistant's dialog shows them.
      list.addEventListener('edit-detail-element', (ev) => {
        ev.stopPropagation();
        const { index } = ev.detail.subElementConfig;
        this.dispatchEvent(new CustomEvent('edit-sub-element', { detail: {
          type: 'feature',
          config: list.features[index],
          context: list.context,
          saveConfig: (feature) => this._changeFeatures({ features: featuresOf(this._config).features.map((old, i) => (i === index ? feature : old)) }),
        }, bubbles: true, composed: true }));
      });
      return list;
    }

    _build() {
      const { schema, computeLabel, computeHelper } = configForm();
      const generic = 'ui.panel.lovelace.editor.card.generic.';
      const form = this._form = (part, changed = (value) => this._change(value)) => {
        const node = el('ha-form', '', {
          schema: part,
          computeLabel: (field) => (field.name === 'features' && field.selector ? '' : computeLabel(field) || this._hass.localize(generic + field.name)
            || this._hass.localize(`ui.panel.lovelace.editor.card.tile.${field.name}`) || field.name),
          computeHelper,
        });
        node.addEventListener('value-changed', (ev) => {
          ev.stopPropagation();
          changed(ev.detail.value);
        });
        return node;
      };
      const tile = 'ui.panel.lovelace.editor.card.tile.features_position_options.';
      this._position = form([{ name: 'features_position', required: true, selector: { select: { mode: 'box',
        options: POSITIONS.map((value) => ({
          value,
          label: this._hass.localize(tile + value),
          description: this._hass.localize(`${tile}${value}_description`),
          image: { src: `/static/images/form/tile_features_position_${value}.svg`,
            src_dark: `/static/images/form/tile_features_position_${value}_dark.svg`, flip_rtl: true },
        })) } } }], ({ features_position }) => this._changeFeatures({ features_position }));
      this._main = form(schema);
      this._list = this._buildList();
      const content = el('div', 'content');
      content.append(this._list, this._position);
      const panel = el('ha-expansion-panel', '', { outlined: true, header: this._hass.localize(`${generic}features`) });
      panel.append(el('ha-icon', '', { slot: 'leading-icon', icon: 'mdi:list-box' }), content);
      this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: EDITOR_STYLE }), this._main, panel);
    }

    _update() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this._build();
      const { features, position } = featuresOf(this._config);
      this._main.hass = this._position.hass = this._hass;
      this._main.data = this._config;
      this._position.data = { features_position: position };
      this._position.hidden = !features.length;
      // The same list as long as nothing has changed: it tells the features apart by their objects.
      const key = JSON.stringify([this._config.entity, features]);
      if (key !== this._key) {
        this._key = key;
        this._list.features = features;
        // As a field of a form.
        this._list.data = { entity: this._config.entity, features };
      }
      this._list.hass = this._hass;
      if (!this._list.context || this._list.context.entity_id !== this._config.entity) this._list.context = { entity_id: this._config.entity };
    }
  }

  if (customElements.get('dyson-tile')) return;
  customElements.define('dyson-tile-editor', DysonTileEditor);
  customElements.define('dyson-tile-dialog', DysonDialog);
  customElements.define('dyson-tile', DysonTile);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'dyson-tile',
    name: 'Dyson Tile',
    description: 'A Dyson fan or purifier in one row: on/off, speed and air quality, and a pop-up with everything else.',
    preview: true,
    documentationURL: 'https://github.com/dfritsch86/dyson-tile',
    // Suggested when a Dyson fan is picked in "Add to dashboard".
    getEntitySuggestion: (hass, entity) => (entity.startsWith('fan.') && (hass.entities[entity] || {}).platform === INTEGRATION
      ? { config: { type: 'custom:dyson-tile', entity } } : null),
  });
  console.info(`%c DYSON-TILE %c ${VERSION} `, 'color:#fff;background:#0097a7', 'color:#0097a7');
})();
