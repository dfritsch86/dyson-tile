/*!
 * Dyson Tile for Home Assistant
 * A Dyson fan or purifier in one row, in the look of Home Assistant's own tiles, with a pop-up for everything else.
 * Needs the hass_dyson integration (https://github.com/cmgrayb/hass-dyson). No dependencies, no build step. MIT license.
 */
(() => {
  'use strict';

  const VERSION = '0.14.0';
  const INTEGRATION = 'hass_dyson';

  // ================================================================ helpers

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
  const RED = 'var(--red-color, #f44336)';
  // An error keeps the device from doing its job. With a warning it still works, but somebody should take care of it.
  const WARNING = 'var(--warning-color, #ffa600)';
  const problemColor = (problem) => (problem.warning ? WARNING : RED);
  // Errors before warnings, otherwise in the given order.
  const bySeverity = (problems) => problems.sort((a, b) => !!a.warning - !!b.warning);

  const put = (text, value) => text.replace(/\{.\}/, value);

  function formatNumber(value, language, options) {
    try {
      return new Intl.NumberFormat(language, options).format(value);
    } catch (err) {
      return String(value);
    }
  }

  // Home Assistant lets people choose number punctuation independently of the language.
  function decimal(value, locale, options) {
    const { number_format: style, language } = locale;
    const languages = { comma_decimal: 'en-US', decimal_comma: 'de', space_comma: 'fr', quote_decimal: 'de-CH', none: 'en-US' };
    return formatNumber(value, style === 'system' ? undefined : languages[style] || language,
      style === 'none' ? { ...options, useGrouping: false } : options);
  }

  function clockTime(hass, date, options = {}) {
    const { language, time_format: style, time_zone: zone } = hass.locale;
    const twelve = style === '12' || (style !== '24' &&
      new Intl.DateTimeFormat(style === 'system' ? undefined : language, { hour: 'numeric' }).resolvedOptions().hour12);
    return new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', hourCycle: twelve ? 'h12' : 'h23',
      timeZone: zone === 'server' ? hass.config.time_zone : undefined, ...options }).format(date);
  }

  // A color of Home Assistant's color picker: one of the theme, or any CSS color.
  function cssColor(value) {
    if (!value || value === 'state') return undefined;
    const name = `--${value}-color`;
    if (/^[a-z-]+$/.test(value) && getComputedStyle(document.body).getPropertyValue(name).trim()) return `var(${name})`;
    return CSS.supports('color', value) ? value : undefined;
  }

  // "1 hr 45 min"
  function formatMinutes(minutes, language) {
    const unit = (value, name) => formatNumber(value, language, { style: 'unit', unit: name, unitDisplay: 'short' });
    return [minutes >= 60 && unit(Math.floor(minutes / 60), 'hour'), minutes % 60 && unit(minutes % 60, 'minute')].filter(Boolean).join(' ');
  }

  // Only the states of this device matter, of all that change in a home.
  const isSame = (old, hass, d) => !!old && !!d?.ids
    && old.devices === hass.devices && old.config === hass.config && old.entities === hass.entities
    && old.localize === hass.localize && old.locale === hass.locale
    && old.formatEntityName === hass.formatEntityName && old.formatEntityState === hass.formatEntityState && !d.ids.some((id) => old.states[id] !== hass.states[id]);

  // The chosen name: a text, or what Home Assistant's name setting made of it.
  const nameFor = (hass, st, { name }) => (typeof name === 'string' ? name : name ? hass.formatEntityName(st, name) : st.attributes.friendly_name || st.entity_id);

  // ================================================================ words every card needs

  // Only those Home Assistant has no translation for. A card adds its own in TEXT, which wins if a word is in both.
  const WORDS = {
    en: { deepLink: 'Deep link', deepLinkHint: 'Enter the part after # in the view URL. Leave empty to disable.',
      mode: 'Mode', settings: 'Settings', off: 'Off', left: '{n} left', device: 'Device', firmware: 'Firmware', upToDate: 'Up to date', update: 'Update available',
      showProblems: 'Show errors and warnings', problemsHint: 'Badge on the icon, and the message instead of the state. The pop-up always shows them.',
      stateContent: 'State content', hideState: 'Hide state', cChanged: 'Last changed', tap: 'Default: opens the pop-up' },
    de: { deepLink: 'Direktlink', deepLinkHint: 'Gib den Teil nach # in der URL der Ansicht ein. Zum Deaktivieren leer lassen.',
      mode: 'Modus', settings: 'Einstellungen', off: 'Aus', left: 'noch {n}', device: 'Gerät', firmware: 'Firmware', upToDate: 'Aktuell', update: 'Update verfügbar',
      showProblems: 'Fehler und Warnungen anzeigen', problemsHint: 'Badge am Symbol und die Meldung anstelle des Status. Das Pop-up zeigt sie immer.',
      stateContent: 'Statusinhalt', hideState: 'Status ausblenden', cChanged: 'Zuletzt geändert', tap: 'Standard: öffnet das Pop-up' },
    es: { deepLink: 'Enlace directo', deepLinkHint: 'Introduce la parte que sigue a # en la URL de la vista. Déjalo vacío para desactivar.',
      mode: 'Modo', settings: 'Ajustes', off: 'Apagado', left: 'queda {n}', device: 'Dispositivo', firmware: 'Firmware', upToDate: 'Actualizado', update: 'Actualización disponible',
      showProblems: 'Mostrar errores y avisos', problemsHint: 'Insignia en el icono y el mensaje en lugar del estado. La ventana emergente los muestra siempre.',
      stateContent: 'Contenido del estado', hideState: 'Ocultar estado', cChanged: 'Último cambio', tap: 'Por defecto: abre la ventana' },
    fr: { deepLink: 'Lien direct', deepLinkHint: 'Saisissez la partie après # dans l’URL de la vue. Laissez vide pour désactiver.',
      mode: 'Mode', settings: 'Paramètres', off: 'Éteint', left: 'reste {n}', device: 'Appareil', firmware: 'Micrologiciel', upToDate: 'À jour', update: 'Mise à jour disponible',
      showProblems: 'Afficher les erreurs et avertissements', problemsHint: 'Badge sur l\'icône et message à la place de l\'état. La fenêtre contextuelle les affiche toujours.',
      stateContent: 'Contenu de l\'état', hideState: 'Masquer l\'état', cChanged: 'Dernière modification', tap: 'Par défaut : ouvre la fenêtre' },
    it: { deepLink: 'Link diretto', deepLinkHint: 'Inserisci la parte dopo # nell’URL della vista. Lascia vuoto per disattivare.',
      mode: 'Modalità', settings: 'Impostazioni', off: 'Spento', left: 'resta {n}', device: 'Dispositivo', firmware: 'Firmware', upToDate: 'Aggiornato', update: 'Aggiornamento disponibile',
      showProblems: 'Mostra errori e avvisi', problemsHint: 'Badge sull\'icona e messaggio al posto dello stato. La finestra popup li mostra sempre.',
      stateContent: 'Contenuto dello stato', hideState: 'Nascondi stato', cChanged: 'Ultima modifica', tap: 'Predefinito: apre la finestra' },
    nl: { deepLink: 'Directe link', deepLinkHint: 'Vul het deel na # in de URL van de weergave in. Laat leeg om uit te schakelen.',
      mode: 'Modus', settings: 'Instellingen', off: 'Uit', left: 'nog {n}', device: 'Apparaat', firmware: 'Firmware', upToDate: 'Bijgewerkt', update: 'Update beschikbaar',
      showProblems: 'Fouten en waarschuwingen tonen', problemsHint: 'Badge op het pictogram en de melding in plaats van de status. De pop-up toont ze altijd.',
      stateContent: 'Inhoud van de status', hideState: 'Status verbergen', cChanged: 'Laatst gewijzigd', tap: 'Standaard: opent de pop-up' },
  };

  const texts = {};
  function textFor(language) {
    const wanted = (language || 'en').split('-')[0];
    const key = TEXT[wanted] ? wanted : 'en';
    return texts[key] = texts[key] || { ...WORDS[key], ...TEXT[key] };
  }
  // The editor form gets no data, but Home Assistant sets the page's language.
  const editorText = () => textFor(document.documentElement.lang);

  // ================================================================ Home Assistant's elements

  // Let the native tile choose and render its warning, including while Home Assistant starts.
  const MISSING_ENTITY = Symbol('missing entity');
  async function showMissingEntity(host) {
    const { entity } = host._config;
    const root = host.shadowRoot;
    const current = root.firstElementChild;
    if (current?.localName === 'hui-tile-card' && current.dataset.entity === entity) {
      current.hass = host.hass;
      return;
    }
    const pending = document.createComment(entity);
    root.replaceChildren(pending);
    const helpers = await window.loadCardHelpers();
    if (!pending.parentNode) return; // The entity arrived or the card changed while loading.
    const tile = helpers.createCardElement({ type: 'tile', entity });
    tile.dataset.entity = entity;
    tile.style.display = 'block';
    tile.style.height = '100%';
    if (host.hass) tile.hass = host.hass;
    pending.replaceWith(tile);
  }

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
  function loadControls(entity, types) {
    if (!controls && window.loadCardHelpers) {
      controls = window.loadCardHelpers().then((helpers) => {
        for (const type of types) helpers.createCardElement({ type: 'tile', entity, features: [{ type }] });
      }).catch(() => { controls = undefined; });
    }
  }

  // ================================================================ the look

  // A card adds what only it has.
  const BASE_STYLE = `
    ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
    ha-card:not(.plain) { transition: box-shadow .18s ease-in-out, border-color .18s ease-in-out; }
    ha-card:has(ha-tile-container[focused]) { border-color: var(--color);
      box-shadow: var(--ha-card-box-shadow, 0 0 0 0 transparent), 0 0 0 1px var(--color); }
    ha-tile-container { --tile-color: var(--color); }
    ha-tile-icon { --tile-icon-color: var(--tile-color); }
    ha-tile-badge { position: absolute; top: 3px; inset-inline-end: 3px; }
    ha-tile-badge span { font-size: 11px; font-weight: 700; line-height: 16px; }
    hui-card-features { --feature-color: var(--tile-color); }
    [slot=secondary][hidden], .row[hidden] { display: none; }
    /* Rows in the pop-up. */
    .row { position: relative; display: flex; align-items: center; gap: 10px; min-width: 0; --tile-color: var(--color); }
    .background { position: absolute; inset: -4px -8px; border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg)); overflow: hidden;
      -webkit-tap-highlight-color: transparent; --ha-ripple-color: var(--color); --ha-ripple-hover-opacity: .04; --ha-ripple-pressed-opacity: .12; }
    .background[role=button] { cursor: pointer; }
    .background:focus { outline: none; }
    .background:focus-visible { box-shadow: inset 0 0 0 2px var(--color); }
    .content { position: relative; flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 10px;
      pointer-events: none; }
    .symbol { position: relative; display: flex; flex: none; }
    ha-tile-icon:not([slot=icon]) { position: relative; padding: 6px; margin: -6px; }
    ha-tile-info:not([slot=info]) { position: relative; min-width: 0; }
    .error { padding: 16px; color: var(--error-color); }
    /* The pop-up. */
    .page { display: flex; flex-direction: column; gap: 12px; }
    .page.columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; }
    .page.lines .name, .page.lines .state { white-space: normal; overflow-wrap: anywhere; }
    .control { position: relative; flex: none; width: calc(50% - 4px); }
    .value { position: relative; flex: none; max-width: 60%; font-size: 14px; color: var(--secondary-text-color); pointer-events: none; }
    /* The value next to a finger or the mouse, with the look of that of Home Assistant's slider. */
    .bubble { position: fixed; inset: auto; margin: 0; border: 0; padding: .2em .4em; pointer-events: none; user-select: none;
      transform: translate(-50%, -100%); font-size: 14px; line-height: normal; white-space: nowrap; border-radius: 12px;
      color: var(--primary-text-color); background: var(--clear-background-color, var(--card-background-color));
      box-shadow: 0 2px 5px rgba(0, 0, 0, .2); }
    h3 { margin: 4px 0 0; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--secondary-text-color); }
    hr { width: 100%; border: 0; border-top: 1px solid var(--divider-color); margin: 4px 0; }
    .arrow { position: relative; flex: none; color: var(--secondary-text-color); pointer-events: none; }
    .arrow:dir(rtl) { transform: scaleX(-1); }
    ha-control-select, ha-control-select-menu, ha-control-switch { display: block; width: 100%; }
    ha-control-select { --control-select-color: var(--color); --control-select-thickness: 36px; --control-select-border-radius: 12px;
      --control-select-button-border-radius: 12px; --control-select-padding: 0; --mdc-icon-size: 18px; font-size: 13px; font-weight: 500; }
    ha-control-select-menu { height: 36px; line-height: 1.2; --control-select-menu-height: 36px; --control-select-menu-border-radius: 12px;
      --control-select-menu-focus-color: var(--color); }
    /* Three looks: the full color for on, a light one with a colored icon for off, and grey if it cannot be used. */
    ha-control-switch { --control-switch-on-color: var(--color); --control-switch-off-color: color-mix(in srgb, var(--color) 35%, var(--card-background-color, #fff));
      --control-switch-thickness: 36px; --control-switch-border-radius: 12px; --control-switch-padding: 0px; --mdc-icon-size: 20px; }
    ha-control-switch:not(.on) ha-icon { color: var(--color); }
    .disabled ha-control-switch { --control-switch-on-color: var(--disabled-color); --control-switch-off-color: var(--disabled-color); }
    .disabled ha-control-switch ha-icon { color: #fff; }
    ha-control-button { width: 100%; height: 36px; --control-button-border-radius: 12px; --control-button-background-color: var(--color); --control-button-icon-color: var(--color); }
    .native { --feature-height: 36px; --feature-color: var(--color); }
  `;

  const EDITOR_BASE_STYLE = `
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
    ha-more-info-info, ha-more-info-history-and-logbook { flex: 1; min-width: 0; }
    ha-more-info-history-and-logbook { padding: 8px 0 24px; }
  `;

  // ================================================================ controls of the pop-up

  // A control shows the chosen value until the device has reported it, for a few seconds at most.
  class Control {
    constructor(onChange) {
      this.onChange = onChange;
      this.root = el('div', 'control');
    }

    // With a delay, only the last of several quick changes is sent.
    choose(value, delay = 0) {
      this.held = value;
      clearTimeout(this.timer);
      const send = () => {
        this.timer = setTimeout(() => { this.held = undefined; if (this.last) this.update(this.last); }, 4000);
        this.onChange(value);
      };
      if (delay) this.timer = setTimeout(send, delay);
      else send();
      if (this.last) this.update(this.last);
    }

    update(v) {
      this.last = v;
      if (this.held !== undefined && this.held === v.value) this.held = undefined;
      this.value = this.held === undefined ? v.value : this.held;
      this.node.disabled = !!v.gone;
      this.root.classList.toggle('disabled', !!v.gone);
      this.node.label = v.name;
      this.node.ariaLabel = v.name;
      this.show(this.value, v);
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

    // The color of the row can be grey while the switch is off, that of the switch is not.
    show(value, { color }) {
      this.node.checked = !!value;
      this.node.classList.toggle('on', !!value);
      if (color) this.node.style.setProperty('--color', color);
    }
  }

  // A few choices next to each other: { value, label, icon }.
  class Choice extends Control {
    constructor(onChange) {
      super(onChange);
      this.node = el('ha-control-select');
      this.node.addEventListener('value-changed', (ev) => { if (ev.detail.value !== undefined) this.choose(ev.detail.value); });
      this.root.append(this.node);
    }

    // "short" leaves out the labels if there is no room for them.
    show(value, { options, short }) {
      const key = JSON.stringify([options, short]);
      if (key !== this.key) {
        this.key = key;
        // Home Assistant puts the label below the icon, which needs more height, so both go in as the icon.
        this.node.options = options.map(({ icon, label, value: id }) => {
          const both = el('span');
          both.style.cssText = 'display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%;';
          both.append(...(icon ? [el('ha-icon', '', { icon })] : []), ...(icon && short ? [] : [label]));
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

  // The value next to a finger or the mouse, above everything else, because a scrolling area would cut it off.
  class Bubble {
    constructor() { this.root = el('div', 'bubble', { popover: 'manual', ariaHidden: 'true' }); }

    show(x, y, text) {
      if (!this.root.isConnected) return;
      this.root.textContent = text;
      if (!this.root.matches(':popover-open')) this.root.showPopover();
      const half = this.root.offsetWidth / 2 + 4;
      this.root.style.left = `${clamp(x, half, window.innerWidth - half)}px`;
      this.root.style.top = `${y - 4}px`;
    }

    hide() { if (this.root.matches(':popover-open')) this.root.hidePopover(); }
  }

  // One of Home Assistant's own features, next to the name of a row.
  class Native {
    constructor(feature, cls = 'control native') { this.root = el('hui-card-features', cls, { position: 'inline', features: [feature] }); }

    update({ hass, id }) {
      this.root.hass = hass;
      if (!this.root.context || this.root.context.entity_id !== id) this.root.context = { entity_id: id };
    }
  }

  // ================================================================ one row

  // Icon, name with state, and controls. The elements stay in place and only their values change, so an update never
  // interrupts a finger on a slider. Without an icon it is a line of a page with settings.
  let rows = 0;
  class Row {
    constructor({ onIcon, onInfo = {}, control, arrow, plain, tile }) {
      const id = `info-${rows += 1}`;
      const used = Object.values(onInfo).some(Boolean);
      const info = el('ha-tile-info', '', { id });
      info.append(this.name = el('span', 'name', { slot: 'primary' }), this.state = el('span', 'state', { slot: 'secondary' }));
      if (!plain) {
        const active = !!onIcon && Object.values(onIcon).some(Boolean);
        this.icon = el('ha-tile-icon', '', { interactive: active, actionHandlerOptions: pressOptions(onIcon || {}) });
        if (active) this.icon.style.pointerEvents = 'auto';
        // With only hold or double tap on the icon, a single tap still belongs to the tile.
        const actions = tile && active && !onIcon.tap ? { ...onIcon, tap: onInfo.tap } : onIcon;
        runPresses(this.icon, actions || {});
        this.icon.append(this.symbol = el('ha-state-icon', '', { slot: 'icon' }));
      }

      // On the dashboard Home Assistant owns the entire surface, including presses and feature placement.
      if (tile) {
        this.root = el('ha-tile-container', '', { interactive: used, actionHandlerOptions: { ...pressOptions(onInfo), disabled: !used } });
        runPresses(this.root, onInfo);
        this.icon.slot = 'icon';
        info.slot = 'info';
        this.name.id = 'name';
        this.root.append(this.icon, info);
        return;
      }

      // Dialog rows can have a trailing control, a navigation arrow or no icon at all.
      this.root = el('div', 'row');
      this.background = el('div', 'background');
      this.background.append(el('ha-ripple', '', { disabled: !used }));
      if (used) {
        this.background.setAttribute('role', 'button');
        this.background.setAttribute('aria-labelledby', id);
        this.background.tabIndex = 0;
        runPresses(this.background, onInfo);
      }
      listenForPresses(this.background, { ...pressOptions(onInfo), disabled: !used });
      const content = el('div', 'content');
      if (this.icon) {
        const box = el('div', 'symbol');
        box.append(this.icon);
        content.append(box);
      }
      content.append(info);
      this.root.append(this.background, content);
      this.control = control;
      if (control) this.root.append(control.root);
      if (arrow) this.root.append(el('ha-icon', 'arrow', { icon: 'mdi:chevron-right' }));
    }

    // A text in place of the state for now, such as the value under a finger. Without one, the state is back.
    say(text) {
      this.said = text;
      if (text !== undefined) this.state.textContent = text;
      else if (this.last) this._showState(this.last);
    }

    // Several parts. A part that is no text is for Home Assistant's own state display, which also keeps times up to date.
    _showState({ state, entity, hass }) {
      const parts = [state].flat().filter(Boolean);
      this.state.hidden = !parts.length;
      const old = [...this.state.children];
      this.state.replaceChildren(...parts.flatMap((part, i) => {
        const node = typeof part === 'string' ? part
          : Object.assign(old.find((n) => n.content === part.content) || el('state-display'), { content: part.content, stateObj: entity, hass });
        return i ? [' · ', node] : [node];
      }));
    }

    update(v) {
      this.last = v;
      this.root.hidden = !!v.hidden;
      this.root.style.setProperty('--color', v.color);
      this.name.textContent = v.name;
      if (this.said === undefined) this._showState(v);
      if (this.icon) {
        this.symbol.icon = v.icon;
        this.symbol.stateObj = v.entity;
        this.symbol.hass = v.hass;
        this.icon.accessibleLabel = v.iconLabel || v.name;
        // Older tile icons take the button name from their slotted content.
        if (this.icon.interactive && !('accessibleLabel' in Object.getPrototypeOf(this.icon))) {
          this.symbol.role = 'img';
          this.symbol.ariaLabel = this.icon.accessibleLabel;
        }
        // The number of problems, if there are several, in the color of the worst one.
        const problems = v.problems || [];
        if (problems.length) {
          if (!this.badge) {
            this.badge = el('ha-tile-badge');
            this.icon.append(this.badge);
          }
          this.badge.style.setProperty('--tile-badge-background-color', problemColor(problems[0]));
          if (problems.length > 1) this.badge.replaceChildren(el('span', '', { textContent: problems.length }));
          else this.badge.replaceChildren(el('ha-icon', '', { icon: problems[0].icon || 'mdi:exclamation-thick' }));
        } else if (this.badge) {
          this.badge.remove();
          this.badge = undefined;
        }
      }
      if (this.control) this.control.update({ name: v.name, hass: v.hass, ...v.control });
      if (v.value !== undefined) {
        if (!this.value) this.root.append(this.value = el('div', 'value'));
        this.value.textContent = v.value;
      }
    }
  }

  // ================================================================ the pop-up

  // What changes while a pop-up is open: the contexts it subscribes to, and what of Home Assistant's data each one is.
  // https://developers.home-assistant.io/docs/frontend/data#available-contexts
  const LIVE = { states: (states) => ({ states }), entities: (entities) => ({ entities }), devices: (devices) => ({ devices }),
    hassConfig: (all) => all, hassFormatters: (all) => all, hassInternationalization: (all) => all };

  // The native details combine history and logbook. Numeric sensors have no logbook entries.
  const hasHistory = (hass) => hass.config.components.includes('history');
  function showHistory(hass, id) {
    const st = hass.states[id];
    if (!st) return false;
    const { unit_of_measurement, state_class } = st.attributes;
    return hasHistory(hass) || (hass.config.components.includes('logbook') &&
      !(id.startsWith('sensor.') && (unit_of_measurement || state_class)));
  }

  // Opened through Home Assistant's dialog manager. Its pages are views inside the same dialog, with an arrow back.
  // It takes from the tile only how to read the device: read(hass). It gets the news itself, because the dashboard can
  // replace or hide the tile while the pop-up is open, for example after a lost connection. A card gives the first page (_mainPage) and those
  // that can be opened alone (_pages: name -> [page, title], or nothing if this device does not have it).
  class PagesDialog extends HTMLElement {
    constructor() {
      super();
      this.dialogNext = true;
      this.params = undefined;
    }

    connectedCallback() {
      if (!this.params) return;
      if (!this._dialog) this._build();
      if (!this._d.error) this._subscribe();
    }

    _build() {
      const { tile } = this.params;
      this._views = [];
      this._dialog = el('ha-adaptive-dialog', '', { width: 'medium' });
      this._dialog.addEventListener('closed', (ev) => {
        if (ev.target !== this._dialog) return;
        this._closed();
        this.remove();
      });
      this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: STYLE + DIALOG_STYLE }), this._dialog);
      this._hass = tile.hass;
      this._d = tile.read(this._hass, this.params.config);
      if (this._d.error) {
        queueMicrotask(() => { this._closed(); this.remove(); });
        return;
      }
      this._start();
      this._dialog.open = true;
    }

    _subscribe() {
      this._stops = new Set();
      for (const [context, read] of Object.entries(LIVE)) {
        const event = new Event('context-request', { bubbles: true, composed: true, cancelable: true });
        event.context = context;
        event.subscribe = true;
        event.callback = (value, stop) => {
          if (stop) this._stops.add(stop);
          if (!value) return;
          const old = this._hass;
          this._hass = { ...old, ...read(value) };
          if (!isSame(old, this._hass, this._d)) this.refresh();
        };
        this.dispatchEvent(event);
      }
    }

    refresh() {
      const d = this.params.tile.read(this._hass, this.params.config);
      if (d.error) this.closeDialog();
      else this._update(d);
    }

    _start() {
      const [open, title] = this._pages(this._d)[this.params.page] || [this._mainPage];
      this._openPage(open.call(this, this._d), () => title || this._d.name);
    }

    disconnectedCallback() {
      for (const stop of this._stops || []) stop();
      this._closed();
    }

    // A page is a list of rows; each has a root and an update(d).
    _row(options, read) {
      const row = new Row(options);
      return { row, root: row.root, update: (d) => row.update({ hass: d.hass, color: d.color, ...read(d) }) };
    }

    _title(text) { return { root: el('h3', '', { textContent: text }) }; }

    // Leads to another page.
    _link(title, open, read, control, plain) {
      return this._row({ arrow: true, control, plain, onInfo: { tap: () => this._openPage(open(this._d), () => title) } }, read);
    }

    _line(id, control, read) {
      return this._row({ control, onInfo: { tap: () => this._openDetails(id) } }, (d) => ({ entity: d.hass.states[id], ...read(d) }));
    }

    // "more" is what else the line shows, such as a color.
    _switchLine(id, iconOn, iconOff, name, more) {
      return this._line(id, new Switch((on) => this._call(id.split('.')[0], on ? 'turn_on' : 'turn_off', { entity_id: id }), iconOn, iconOff),
        ({ hass: { states } }) => ({ name, icon: isOn(states[id]) ? iconOn : iconOff, ...more, control: { value: isOn(states[id]), gone: isGone(states[id]) } }));
    }

    // One row for each problem that can come up while the pop-up is open.
    _problemRows(most) {
      return Array.from({ length: most }, (_, i) => this._row({ onInfo: { tap: () => this._openDetails(this._d.problems[i].st.entity_id) } },
        (d) => { const p = d.problems[i]; return p ? { name: p.name, state: p.state, icon: p.icon, color: problemColor(p) } : { name: '', hidden: true }; }));
    }

    // -------------------------------------------------------------- views

    _push(view) {
      const below = this._views[this._views.length - 1];
      if (below) {
        // A keyboard user should be able to go back without tabbing through the whole dialog.
        let focused = this.shadowRoot.activeElement;
        while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
        below.returnFocus = focused?.matches(':focus-visible') ? focused : undefined;
        below.scrolled = this._scrolled();
        for (const node of below.nodes) node.style.display = 'none';
        const arrow = el('ha-icon-button-prev', '', { slot: 'headerNavigationIcon' });
        arrow.addEventListener('click', () => this._goBack());
        view.back = arrow;
        view.nodes.push(arrow);
      }
      this._views.push(view);
      this._dialog.append(...view.nodes);
      this._showTop();
      view.update(this._d);
      if (below?.returnFocus) {
        requestAnimationFrame(() => {
          if (this._views.at(-1) !== view || !view.back.isConnected) return;
          // In 2026.9 only the inner icon button delegates focus.
          const root = view.back.shadowRoot;
          const button = root.delegatesFocus ? view.back : root.querySelector('ha-icon-button');
          button.focus({ preventScroll: true });
        });
      }
    }

    _openPage({ rows: list, lines, columns }, title) {
      const root = el('div', `page${lines ? ' lines' : ''}`);
      if (columns) root.classList.add('columns');
      root.append(...list.map((row) => row.root));
      this._push({ title, nodes: [root], update: (d) => { for (const row of list) if (row.update) row.update(d); } });
    }

    // One of the device's entities, without the name of the device.
    _nameOf(st) { return this._d.hass.formatEntityName(st, { type: 'entity' }) || this._d.name; }

    // Something of Home Assistant about one entity, with buttons at the top right.
    _openEntity(tag, entityId, buttons = []) {
      const { hass } = this._d;
      const content = el(tag, '', { hass, entityId });
      const name = () => this._d.hass.states[entityId] ? this._nameOf(this._d.hass.states[entityId]) : this._d.name;
      this._push({ title: name, entityId, details: true, nodes: [content, ...buttons], update: (d) => { content.hass = d.hass; } });
      return content;
    }

    // Home Assistant's own details, with the history and the settings at the top right, as in its dialog.
    _openDetails(entityId) {
      const { hass } = this._d;
      const button = (key, icon, onclick) => {
        const node = el('ha-icon-button', '', { slot: 'headerActionItems', label: hass.localize(`ui.dialogs.more_info_control.${key}`), onclick });
        node.append(el('ha-icon', '', { icon }));
        return node;
      };
      const admin = !!hass.user && hass.user.is_admin;
      const buttons = [];
      if (showHistory(hass, entityId)) buttons.push(button('history', 'mdi:chart-box-outline', () => this._openEntity('ha-more-info-history-and-logbook', entityId)));
      if (admin) {
        buttons.push(button('settings', 'mdi:cog-outline', () => this.dispatchEvent(new CustomEvent('hass-more-info',
          { detail: { entityId, view: 'settings' }, bubbles: true, composed: true }))));
      }
      const content = this._openEntity('ha-more-info-info', entityId, buttons);
      if (!admin) { content.entry = null; return; }
      hass.callWS({ type: 'config/entity_registry/get', entity_id: entityId })
        .then((entry) => { content.entry = entry; }, () => { content.entry = null; });
    }

    _goBack() {
      for (const node of this._views.pop().nodes) node.remove();
      this._showTop();
      const view = this._views.at(-1);
      const target = view.returnFocus;
      view.returnFocus = undefined;
      if (target?.isConnected) target.focus({ preventScroll: true });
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
      const old = this._d;
      this._d = d;
      // Rows capture entity IDs and translated labels when built. Recreate them only when their
      // structure changes, so ordinary state updates leave sliders and navigation alone.
      const componentsChanged = ['history', 'logbook', 'recorder'].some((key) =>
        old.hass.config.components.includes(key) !== d.hass.config.components.includes(key));
      if (this._pages && (old.text !== d.text || old.structure !== d.structure || componentsChanged)) {
        for (const view of this._views) for (const node of view.nodes) node.remove();
        this._views = [];
        this._start();
        return;
      }
      while (this._views.some(({ entityId }) => entityId && (!d.hass.states[entityId] || componentsChanged ||
          old.hass.locale.language !== d.hass.locale.language))) this._goBack();
      for (const view of this._views) view.update(d);
      this._dialog.headerTitle = this._views.at(-1).title();
    }

    _call(domain, service, data) {
      this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
      this._hass.callService(domain, service, data);
    }

    _closed() {
      if (this._told) return;
      this._told = true;
      this.dispatchEvent(new CustomEvent('dialog-closed', { detail: { dialog: this.localName }, bubbles: true, composed: true }));
    }

    closeDialog() {
      // On browser or Companion Back, HA has already popped its dialog entry.
      // Restore just that entry and tell the manager to keep us on its stack.
      if (this._dialog?.open && this._views.length > 1 && history.state?.opensDialog) {
        history.pushState({ dialog: this.localName }, '');
        this._goBack();
        return false;
      }
      if (this._dialog) this._dialog.open = false;
      return true;
    }

    // card-mod calls these on every dialog, because Home Assistant's own ones have them.
    requestUpdate() {}

    get updateComplete() { return Promise.resolve(true); }
  }

  // ================================================================ a tile with features

  const POSITIONS = ['bottom', 'inline'];

  // Places, sizes and actions as on Home Assistant's own tile. A card says which features it has without a choice
  // (featuresOf) and how to build itself anew (_rebuild).
  const WithFeatures = (Base) => class extends Base {
    _checkFeatures({ features, features_position: position }) {
      if (features && !Array.isArray(features)) throw new Error('Set features to a list');
      if (position && !POSITIONS.includes(position)) throw new Error(`Set features_position to ${POSITIONS.join(' or ')}`);
    }

    // Set by the dashboard: "grid" in a section, where a card has a fixed number of rows.
    set layout(layout) {
      if (layout === this._place) return;
      this._place = layout;
      this._rebuild();
    }

    get layout() { return this._place; }

    // Inline puts the first feature next to the name and the others below, in two columns.
    get _layout() {
      const { features, position } = featuresOf(this._config || {});
      const shown = features.filter((feature) => this._isUseful(feature));
      if (position !== 'inline') return { inline: [], below: shown, columns: 1 };
      const below = shown.slice(1);
      return { inline: shown.slice(0, 1), below, columns: clamp(below.length, 1, 2) };
    }

    _isUseful() { return true; }

    getCardSize() { return 1 + Math.ceil(this._layout.below.length / this._layout.columns); }

    // Half the width like Home Assistant's own tile, unless a feature is next to the name.
    getGridOptions() {
      const rows = this.getCardSize();
      return { columns: this._layout.inline.length ? 12 : 6, rows, min_columns: 6, min_rows: rows };
    }

    // What a tap, a hold and a double tap do, on the tile or on its icon ("icon_"). Home Assistant runs the actions.
    // Undefined if there is nothing to do.
    _presses(prefix, tap) {
      const run = (action, ours) => {
        const config = this._config[`${prefix}${action}_action`];
        if (!config) return ours;
        if (config.action === 'none') return undefined;
        const detail = { config: { entity: this._config.entity, [`${action}_action`]: config }, action };
        return () => this.dispatchEvent(new CustomEvent('hass-action', { detail, bubbles: true, composed: true }));
      };
      return { tap: run('tap', tap), hold: run('hold'), double_tap: run('double_tap') };
    }

    _tileIconLabel(name, defaultAction, i18n = this._hass) {
      const action = this._config.icon_tap_action?.action ?? defaultAction;
      return action === 'toggle' ? i18n.localize('ui.card.tile.icon_toggle', { name }) || name : name;
    }

    _arrange(card, row) {
      card.append(row.root);
      const { inline, below, columns } = this._layout;
      row.root.featurePosition = inline.length ? 'inline' : 'bottom';
      row.root.fixedInfoHeight = this._place === 'grid' && this._config.grid_options?.rows !== 'auto';
      if (inline.length || below.length) {
        card.setAttribute('role', 'group');
        card.setAttribute('aria-labelledby', 'name');
      }
      this._features = [];
      this._inline = inline.length ? this._featureList(inline, 'inline') : undefined;
      if (this._inline) row.root.append(this._inline);
      if (below.length) row.root.append(this._featureList(below, 'bottom', columns));
    }

    // Home Assistant's own list of features, as in its tile.
    _featureList(features, position, columns = 1) {
      const list = el('hui-card-features', 'features', { slot: position === 'inline' ? 'features-inline' : 'features', hass: this._hass, context: { entity_id: this._config.entity }, color: this._featureColor, position, columns, features });
      this._features.push(list);
      return list;
    }

    get _featureColor() { return this._config.color; }

    _showDialog(tag, params) {
      this.dispatchEvent(new CustomEvent('show-dialog', {
        detail: { dialogTag: tag, dialogImport: () => customElements.whenDefined(tag), dialogParams: { tile: this, ...params } },
        bubbles: true,
        composed: true,
      }));
    }
  };

  // Lets any other card or badge on the same page open the pop-up, or one of its pages, with Home Assistant's action for
  // custom cards, for example: { action: fire-dom-event, dyson_tile: { entity: fan.living_room, page: air_quality } }.
  // "tiles" are those on the page: they have open(), and _canOpen once they have something to show.
  function listenForOpening(key, tiles) {
    window.addEventListener('ll-custom', ({ detail }) => {
      const { entity, page } = (detail && detail[key]) || {};
      const tile = entity && [...tiles].find((one) => one._canOpen && one._config.entity === entity);
      if (tile) tile.open(page);
    });
  }

  // ================================================================ the tile

  // Without a choice, the card's DEFAULT_FEATURE is next to the name.
  const featuresOf = ({ features, features_position }) => (features ? { features, position: features_position || 'bottom' }
    : { features: [DEFAULT_FEATURE], position: features_position || 'inline' });

  // The pop-up always lists the problems, the tile only if they are wanted.
  const problemsOnTile = (d, config) => (d.gone || config.show_problems === false ? [] : d.problems);

  // Everything on the page that has a refresh() for news that do not come with "hass".
  const watchers = new Set();

  // The row with its features. A card gives its data (_read), what depends on them (_look), and says what a tap on the
  // icon does if it is not the pop-up.
  class BaseTile extends WithFeatures(HTMLElement) {
    connectedCallback() { watchers.add(this); }

    disconnectedCallback() { watchers.delete(this); }

    setConfig(config) {
      const { domain, example } = this.constructor;
      if (!config || typeof config.entity !== 'string' || !config.entity.startsWith(`${domain}.`)) throw new Error(`Set entity to ${example}`);
      this._checkFeatures(config);
      this._config = config;
      this._rebuild();
    }

    _rebuild() {
      this._row = undefined;
      this.refresh();
    }

    set hass(hass) {
      const old = this._hass;
      this._hass = hass;
      for (const node of this._features || []) node.hass = hass;
      if (!isSame(old, hass, this.data)) this.refresh();
    }

    get hass() { return this._hass; }

    call(domain, service, data) {
      this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
      this._hass.callService(domain, service, data);
    }

    _pressIcon() { this.open(); }

    get _canOpen() { return !!this.data && !this.data.error; }

    // Also for the pop-up, even if this tile is no longer on the page.
    read(hass, config = this._config) { return this._read(hass, config); }

    refresh() {
      if (!this._config || !this._hass) return;
      const d = this.data = this.read(this._hass);
      loadControls(this._config.entity, this.constructor.controls);
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      if (d.error) {
        this._row = undefined;
        this._features = [];
        if (d.error === MISSING_ENTITY) return showMissingEntity(this);
        const card = el('ha-card');
        card.append(el('div', 'error', { textContent: d.error }));
        this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), card);
        return;
      }
      if (!this._row) this._build();
      const look = this._look(d);
      this._row.update({ hass: this._hass, name: d.name, iconLabel: this._tileIconLabel(d.name, this.constructor.iconAction),
        state: this._config.hide_state ? undefined : stateContent(d, this._config), problems: problemsOnTile(d, this._config), ...look });
      // For the frame of the card and the features below the row.
      this._card.style.setProperty('--color', look.color);
      this._checkLink();
    }

    _build() {
      this._row = new Row({ tile: true, onInfo: this._presses('', () => this.open()), onIcon: this._presses('icon_', () => this._pressIcon()) });
      this._card = el('ha-card');
      this._arrange(this._card, this._row);
      this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), this._card);
    }

    open(page) { this._showDialog(`${this.localName}-dialog`, { config: this._config, page }); }
  }

  // ================================================================ the editor

  // Folded sections, with the names and icons of Home Assistant's own tile. "flatten" keeps the options on one level.
  const section = (name, icon, schema, more) => ({ type: 'expandable', name, icon, flatten: true, schema, ...more });
  const contentSection = (text, without = []) => section('content', 'mdi:text-short', [
    { name: 'name', selector: { entity_name: {} }, context: { entity: 'entity' } },
    { name: 'icon', selector: { icon: {} }, context: { icon_entity: 'entity' } },
    { name: 'color', selector: { ui_color: { default_color: 'state', include_state: true } } },
    { name: 'hide_state', selector: { boolean: {} } },
    // Home Assistant's own list of state contents has no room for those of the card.
    { name: 'state_content', visible: { field: 'hide_state', operator: 'not_eq', value: true },
      selector: { select: { multiple: true, reorder: true, mode: 'dropdown', options: Object.entries(STATE_CONTENT).map(([value, key]) => ({ value, label: text[key] })) } } },
    { name: 'deep_link', selector: { text: {} } },
    { name: 'show_problems', selector: { boolean: {} } },
  ].filter(({ name }) => !without.includes(name)));
  const interactionsSection = () => section('interactions', 'mdi:gesture-tap', [
    { name: 'tap_action', selector: { ui_action: {} } },
    { name: 'icon_tap_action', selector: { ui_action: {} } },
    { name: '', type: 'optional_actions', flatten: true, schema: ['hold_action', 'icon_hold_action', 'double_tap_action', 'icon_double_tap_action']
      .map((name) => ({ name, selector: { ui_action: { default_action: 'none' } } })) },
  ]);

  // The labels and helper texts of these sections, with those of the card. Without one, Home Assistant's own is used.
  const fieldTexts = (text, labels = {}, helpers = {}) => {
    const label = { deep_link: text.deepLink, entity: text.entity, state_content: text.stateContent, hide_state: text.hideState, show_problems: text.showProblems, ...labels };
    const helper = { deep_link: text.deepLinkHint, state_content: text.content, show_problems: text.problemsHint, tap_action: text.tap, icon_tap_action: text.tap, ...helpers };
    return { computeLabel: ({ name }) => label[name], computeHelper: ({ name }) => helper[name] };
  };

  // Forms, with Home Assistant's own list of features as the last section, as in the editor of its tile.
  class TileEditor extends HTMLElement {
    // Settings that are on unless somebody turns them off, so they only leave something behind while they are off.
    get _onByDefault() { return ['show_problems']; }

    _shown(config) { return { ...Object.fromEntries(this._onByDefault.map((key) => [key, true])), ...config }; }

    _clean(config) { return Object.fromEntries(Object.entries(config).filter(([key, value]) => !(value && this._onByDefault.includes(key)))); }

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

    _form(schema, changed = (value) => this._change(value)) {
      const generic = 'ui.panel.lovelace.editor.card.generic.';
      const node = el('ha-form', '', {
        schema,
        computeLabel: (field) => (field.name === 'features' && field.selector ? '' : this._labels.computeLabel(field) || this._hass.localize(generic + field.name)
          || this._hass.localize(`ui.panel.lovelace.editor.card.tile.${field.name}`) || field.name),
        computeHelper: (field) => this._labels.computeHelper(field),
      });
      node.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        changed(ev.detail.value);
      });
      return node;
    }

    // What else belongs into the section with the features.
    _moreOfFeatures() { return []; }

    _build() {
      const sections = this._sections();
      const tile = 'ui.panel.lovelace.editor.card.tile.features_position_options.';
      this._position = this._form([{ name: 'features_position', required: true, selector: { select: { mode: 'box',
        options: POSITIONS.map((value) => ({
          value,
          label: this._hass.localize(tile + value),
          description: this._hass.localize(`${tile}${value}_description`),
          image: { src: `/static/images/form/tile_features_position_${value}.svg`,
            src_dark: `/static/images/form/tile_features_position_${value}_dark.svg`, flip_rtl: true },
        })) } } }], ({ features_position }) => this._changeFeatures({ features_position }));
      this._list = this._buildList();
      const content = el('div', 'content');
      content.append(this._list, this._position, ...this._moreOfFeatures());
      const panel = el('ha-expansion-panel', '', { outlined: true, header: this._hass.localize('ui.panel.lovelace.editor.card.generic.features') });
      panel.append(el('ha-icon', '', { slot: 'leading-icon', icon: 'mdi:list-box' }), content);
      (this.shadowRoot || this.attachShadow({ mode: 'open' })).replaceChildren(el('style', '', { textContent: EDITOR_STYLE }), ...sections, panel);
    }

    _update() {
      if (!this._config || !this._hass) return;
      const language = this._hass.locale.language;
      if (!this.shadowRoot || language !== this._language) {
        this._language = language;
        this._text = textFor(language);
        this._key = undefined;
        this._build();
      }
      const { features, position } = featuresOf(this._config);
      for (const form of [...this._forms, this._position]) form.hass = this._hass;
      for (const form of this._forms) form.data = this._config;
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
      if (this._fill) this._fill();
    }
  }
  // Optional for tiles with a dialog. Home Assistant uses location-changed for its
  // own navigation. A direct link can arrive before either the tile or its data.
  const linkEvents = ['location-changed', 'hashchange', 'popstate'];
  const WithDeepLink = (Base) => class extends Base {
    connectedCallback() {
      super.connectedCallback();
      for (const event of linkEvents) window.addEventListener(event, this._checkLink);
      this._checkLink();
    }

    disconnectedCallback() {
      for (const event of linkEvents) window.removeEventListener(event, this._checkLink);
      cancelAnimationFrame(this._linkFrame);
      this._linkFrame = undefined;
      super.disconnectedCallback();
    }

    _checkLink = () => {
      if (!this._config?.deep_link || !location.hash || !this.isConnected || !this._canOpen || this._linkFrame !== undefined) return;
      // Let the view finish mounting, then recheck in case navigation replaced it.
      this._linkFrame = requestAnimationFrame(() => {
        this._linkFrame = undefined;
        const link = this._config.deep_link;
        if (!this._canOpen || typeof link !== 'string' || !location.hash) return;
        const url = new URL(location.href);
        const hash = url.hash;
        url.hash = link.trim();
        if (url.hash !== hash) return;
        // Consume once before HA pushes its dialog history entry. Back and close
        // then return to the view without opening the dialog again.
        url.hash = '';
        history.replaceState(history.state, '', url);
        this.open();
      });
    };
  };

  // Status and program on the left. Keep each reading with its label on the right.
  const headingStyle = (name) => `
    .${name}-heading { display: flex; gap: 12px; align-items: center; min-height: 56px; padding: 3px 0; }
    .${name}-heading .status-icon { display: grid; place-items: center; flex: 0 0 40px; height: 40px; border-radius: 50%;
      color: var(--status-color); background: color-mix(in srgb, var(--status-color) 20%, transparent); }
    .${name}-labels { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .${name}-labels:has(> .${name}-estimate:not([hidden])) {
      display: grid; grid-template-columns: minmax(0, 1fr) var(--reading-width, 55%);
      align-items: center; column-gap: 12px;
    }
    .${name}-heading h2 { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.25; align-self: end; }
    .${name}-heading p { margin: 0; color: var(--secondary-text-color); font-size: 13px; line-height: 18px; align-self: start; }
    .${name}-estimate { grid-column: 2; grid-row: 1 / 3; display: grid; gap: 4px; min-width: 0;
      color: var(--secondary-text-color); font-size: 13px; }
    .${name}-estimate > div { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .${name}-estimate strong { color: var(--color); font-size: 17px; font-weight: 600; text-align: end;
      font-variant-numeric: tabular-nums; overflow-wrap: normal; flex-shrink: 0; max-width: 60%; }
    @media (max-width: 365px) {
      .${name}-heading { gap: 8px; }
      .${name}-labels:has(> .${name}-estimate:not([hidden])) { column-gap: 8px; grid-template-columns: minmax(0, 1fr) var(--reading-width, 58%); }
    }
  `;
  // Let the status and the readings wrap as units. Reserve the trailing 42 px
  // for power even when a long scene name pushes the readings to a second line.
  const powerHeadingStyle = (name) => headingStyle(name) + `
    .power-heading { position: relative; container: heading / inline-size; flex-wrap: wrap;
      gap: 10px 12px; --power-space: 54px; }
    .power-heading:has(.header-power[hidden]) { --power-space: 0px; }
    .power-heading .header-power { position: absolute; inset-inline-end: 0; top: min(50%, 31px); transform: translateY(-50%);
      width: 42px; height: 42px; pointer-events: auto; }
    .power-heading .header-power[hidden], .power-heading [hidden] { display: none; }
    .power-heading .heading-status { display: flex; align-items: center; gap: 12px; min-height: 42px;
      flex: 100 1 max-content; min-width: 0; max-width: calc(100% - var(--power-space)); }
    .power-heading .${name}-labels { flex: 1 1 auto; }
    .power-heading .${name}-estimate { flex: 1 1 max-content; min-width: 144px;
      max-width: calc(100% - var(--power-space)); margin-inline-end: var(--power-space); line-height: 20px; }
    .power-heading .${name}-estimate strong { font-size: 16px; overflow-wrap: anywhere; }
    .power-heading .${name}-estimate > div { overflow-wrap: anywhere; }
    @container heading (max-width: 339px) {
      .power-heading .header-power { top: 3px; transform: none; }
      .power-heading .${name}-estimate { flex-basis: 100%; max-width: 100%; margin: 0;
        grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; }
      .power-heading .${name}-estimate > div { flex-direction: column; gap: 2px; line-height: 18px; }
      .power-heading .${name}-estimate strong { max-width: 100%; font-size: 17px; line-height: 20px; text-align: start; }
    }
  `;

  function powerHeading(root, status, readings, toggle) {
    root.classList.add('power-heading');
    status.classList.add('heading-status');
    const power = el('ha-control-button', 'header-power');
    power.append(el('ha-icon', '', { icon: 'mdi:power' }));
    power.onclick = () => {
      if (power.isConnected && !power.hidden && !power.disabled) toggle();
    };
    root.append(status, readings, power);
    return (label, available, supported = true) => {
      power.label = power.ariaLabel = label;
      power.hidden = !supported;
      power.disabled = !available || !supported;
    };
  }
  // Keep the row's icon actions, details button and slider. Only the label layout changes.
  const SLIDER_HEADING_STYLE = `${powerHeadingStyle('slider')}
    .row.slider-row { flex-direction: column; align-items: stretch; gap: 12px; }
    .slider-row .slider-heading { flex: none; }
    .slider-row > .control, .slider-row > .level { width: 100%; }
    .slider-row .symbol { width: 40px; justify-content: center; }
    .slider-row ha-tile-icon { transform: scale(1.11); }
    .slider-row .slider-estimate { line-height: 20px; }
    .slider-row .slider-estimate strong { color: color-mix(in srgb, var(--color) 65%, var(--primary-text-color)); }
    .slider-row .slider-estimate > div[hidden] { display: none; }
  `;

  function sliderHeading(row, toggle) {
    row.root.classList.add('slider-row');
    const info = row.root.querySelector('ha-tile-info');
    const labels = el('div', 'slider-labels', { id: info.id });
    const title = el('h2');
    title.append(row.state);
    const subtitle = el('p');
    const readings = el('div', 'slider-estimate');
    const first = el('div');
    const second = el('div');
    const value = el('strong');
    const level = el('strong');
    const label = el('span');
    first.append(label, value);
    second.append(row.name, level);
    readings.append(first, second);
    labels.append(title, subtitle);
    const root = info.parentElement;
    root.classList.add('slider-heading');
    const status = el('div');
    status.append(root.firstElementChild, labels);
    info.remove();
    const power = powerHeading(root, status, readings, toggle);
    return { level, power, update(detail, metric, reading) {
      subtitle.textContent = detail || '';
      first.hidden = !metric;
      label.textContent = metric || '';
      value.textContent = reading || '—';
    } };
  }

  const STYLE = `${BASE_STYLE}
    ${SLIDER_HEADING_STYLE}
    .sweep-toggle { pointer-events: auto; margin-inline: -6px; --mdc-icon-button-size: 40px; color: var(--secondary-text-color); }
    .oscillation .name, .oscillation .state { white-space: normal; overflow-wrap: anywhere; }
    @media (max-width: 380px) {
      .oscillation > .control { width: 36%; }
    }
    .sweep-controls[hidden], .graph[hidden], .air-graph[hidden], .air-graph [hidden] { display: none; }
    /* The name above, the control below at full width. */
    .row.two-rows { flex-wrap: wrap; row-gap: 4px; }
    .two-rows .content { flex-basis: 100%; }
    .page.lines .two-rows:not(:last-child) { margin-bottom: 10px; }
    .control.wide { width: 100%; display: flex; gap: 8px; }
    .wide ha-control-slider { flex: 1; min-width: 0; }
    .wide ha-control-button { flex: none; width: 48px; touch-action: manipulation; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .graph { position: relative; flex: none; width: calc(50% - 38px); pointer-events: none; --feature-height: 36px; --feature-color: var(--color); }
    /* Sideways movements belong to the graph, up and down still scrolls. Time runs to the right in every language. */
    .air-graph { position: relative; height: 96px; direction: ltr; touch-action: pan-y; cursor: crosshair; user-select: none; -webkit-user-select: none;
      -webkit-touch-callout: none; border-radius: 4px; }
    .air-graph:focus { outline: none; }
    .air-graph:focus-visible { box-shadow: 0 0 0 2px var(--divider-color); }
    .air-graph svg { display: block; width: 100%; height: 96px; }
    .air-graph polyline { fill: none; stroke: url(#air); stroke-width: 2px; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
    .air-graph polygon { fill: url(#air); opacity: .18; }
    .air-graph .line { position: absolute; top: 0; bottom: 0; width: 1px; margin-left: -.5px; background: var(--secondary-text-color); pointer-events: none; }
    .air-graph .dot { position: absolute; width: 8px; height: 8px; margin: -6px 0 0 -6px; border: 2px solid var(--card-background-color, #fff); border-radius: 50%; pointer-events: none; }
    ha-control-slider { display: block; width: 100%; --control-slider-color: var(--color); --control-slider-background: var(--color); --control-slider-background-opacity: .2;
      --control-slider-thickness: 36px; --control-slider-border-radius: 12px; }
    .disabled ha-control-slider { --control-slider-color: var(--disabled-color); --control-slider-background: var(--disabled-color); }
    .sweep { position: relative; align-self: center; width: min(280px, 100%); margin: 4px 0 12px; }
    .sweep svg { display: block; width: 100%; }
    .sweep .ring, .sweep .arc { fill: none; stroke: var(--color); stroke-width: 24px; stroke-linecap: round; }
    .sweep .ring { opacity: .2; }
    .sweep .ticks { stroke: var(--secondary-text-color); opacity: .5; }
    .sweep .area { fill: var(--color); opacity: .15; }
    .sweep .middle { fill: var(--color); }
    .sweep ha-icon { position: absolute; inset: 0; margin: auto; width: 28px; height: 28px; --mdc-icon-size: 28px; color: #fff; }
    .sweep span { position: absolute; top: 20%; left: 0; right: 0; text-align: center; font-size: 12px; color: var(--secondary-text-color); }
    .columns .row:has(.bar) { grid-column: 1 / -1; }
    .bar { height: 36px; border-radius: 12px; overflow: hidden; position: relative; }
    .bar::before { content: ''; position: absolute; inset: 0; background: var(--color); opacity: .2; }
    .bar div { position: relative; height: 100%; background: var(--color); }
  `;
  const EDITOR_STYLE = EDITOR_BASE_STYLE;

  // ================================================================ Dyson: data

  // How many of the limits a value has reached.
  const levelOf = (value, limits) => limits.filter((limit) => value >= limit).length;

  const FAN = 'var(--state-fan-active-color, var(--cyan-color, #00bcd4))';
  const WATER = 'var(--blue-color, #2196f3)';

  // All icons are those of Home Assistant for the same thing (icons.json of its integrations), as far as it has one.

  // The air quality categories of Dyson, with the colors of its app.
  const CATEGORIES = ['good', 'fair', 'poor', 'very_poor', 'extremely_poor', 'severe'];
  const AIR_COLORS = ['var(--green-color, #4caf50)', 'var(--yellow-color, #ffeb3b)', 'var(--orange-color, #ff9800)', RED, '#8b1a1a',
    'var(--purple-color, #926bc7)'];
  // Where each category starts, as in the integration (const.py). It measures VOC in thousandths of what it shows.
  const INDEX_LIMITS = [51, 101, 151, 201, 301];
  const POLLUTANTS = [
    { id: 'pm25', keys: ['p25r', 'pm25', 'pact'], name: 'PM2.5', icon: 'mdi:molecule', limits: [36, 54, 71, 151, 251] },
    { id: 'pm10', keys: ['p10r', 'pm10'], name: 'PM10', icon: 'mdi:molecule', limits: [51, 76, 101, 351, 421] },
    { id: 'voc', keys: ['voc'], name: 'VOC', icon: 'mdi:molecule', limits: [0.031, 0.07, 0.09, 0.251, 0.501] },
    { id: 'no2', keys: ['no2'], name: 'NO₂', icon: 'mdi:molecule', limits: [54, 101, 361, 650, 1250] },
    { id: 'hcho', keys: ['hcho'], text: 'hcho', icon: 'mdi:molecule', limits: [0.1, 0.3, 0.5] },
    { id: 'co2', keys: ['co2'], name: 'CO₂', icon: 'mdi:molecule-co2', limits: [441, 941, 1241, 1541, 3051] },
  ];

  // The faults that the integration reports, most urgent first, with its icons. It has no clear words for them.
  // Those with `warning` leave the Dyson working, the others stop it or a part of it.
  const FAULTS = [
    { codes: ['sys'], icon: 'mdi:alert-circle' },
    { codes: ['pwr'], icon: 'mdi:power-plug-off' },
    { codes: ['mflr'], icon: 'mdi:fan-alert' },
    { codes: ['product_error'], text: 'sys', icon: 'mdi:alert-circle' },
    { codes: ['tnke'], icon: 'mdi:water-off' },
    { codes: ['tnkp'], icon: 'mdi:water-alert' },
    { warning: true, codes: ['cldu'], icon: 'mdi:spray-bottle' },
    { warning: true, codes: ['etwd'], icon: 'mdi:wrench' },
    { warning: true, codes: ['filter_replacement'], icon: 'mdi:air-filter' },
    { warning: true, codes: ['carbon_filter'], icon: 'mdi:air-filter' },
    { warning: true, codes: ['fltr', 'hflr'], text: 'filter', icon: 'mdi:air-filter' },
    { warning: true, codes: ['cflr'], text: 'carbon', icon: 'mdi:air-filter' },
    { codes: ['aqs'], icon: 'mdi:air-purifier-off' },
    { codes: ['temp'], icon: 'mdi:thermometer-alert' },
    { codes: ['humi'], icon: 'mdi:water-alert' },
    { warning: true, codes: ['wifi'], icon: 'mdi:wifi-off' },
  ];
  // From here on, the integration asks for a new HEPA filter. It says nothing about the carbon filter.
  const FILTER_LOW = 10;

  // The words Home Assistant and the integration have no translation for. Everything else comes from them.
  const TEXT = {
    en: { modes: { auto: 'Auto', manual: 'Manual', normal: 'Manual', heat: 'Heat' }, waters: { soft: 'Soft', medium: 'Medium', hard: 'Hard' },
      states: { local: 'Local', cloud: 'Cloud', breeze: 'Breeze', custom: 'Custom' },
      oscillation: 'Oscillation', air: 'Air quality', sweep: 'Aim and width', aim: 'Aim', width: 'Sweep width', direction: 'Direction', front: 'Front', back: 'Back',
      humidifier: 'Humidifier', target: 'Target humidity', automatic: 'automatic', hardness: 'Water hardness', cleaning: 'Next cleaning', cleaningLeft: 'Cleaning time left', night: 'Night', nightMode: 'Night mode', timer: 'Turn off after',
      filter: 'Filter', hepa: 'HEPA filter', carbon: 'Carbon filter', monitoring: 'Air monitoring when off', updates: 'Automatic updates', connection: 'Connection', reconnect: 'Reconnect',
      index: 'Index {n}', mostly: 'mostly {s}', pollutants: 'Pollutants, last 24 hours', hcho: 'Formaldehyde', replace: 'Replace filter', lost: 'Not connected',
      offIn: 'Turns off in {n}', replaceCarbon: 'Replace carbon filter',
      faults: { sys: 'Device fault', pwr: 'Power supply fault', mflr: 'Motor fault', tnke: 'Water tank empty', tnkp: 'Check water tank', cldu: 'Clean humidifier', etwd: 'Humidifier needs maintenance', aqs: 'Air quality sensor fault', temp: 'Temperature sensor fault', humi: 'Humidity sensor fault', wifi: 'Wi-Fi problem', filter: 'Check filter', carbon: 'Check carbon filter' },
      quality: ['Good', 'Fair', 'Poor', 'Very poor', 'Extremely poor', 'Severe'], airs: ['Good air', 'Fair air', 'Poor air', 'Very poor air', 'Extremely poor air', 'Severe air'],
      entity: 'Dyson fan or purifier', cSpeed: 'Speed', fanSpeed: 'Fan speed', cMode: 'Mode', cIndex: 'Air quality index', cFilter: 'Filter life', content: 'Default: speed and air quality. A problem takes the place of the air quality.',
      iconTap: 'Default: switches the Dyson on or off' },
    de: { modes: { auto: 'Auto', manual: 'Manuell', normal: 'Manuell', heat: 'Heizen' }, waters: { soft: 'Weich', medium: 'Mittel', hard: 'Hart' },
      states: { local: 'Lokal', cloud: 'Cloud', breeze: 'Brise', custom: 'Eigene' },
      oscillation: 'Schwenken', air: 'Luftqualität', sweep: 'Ausrichtung und Breite', aim: 'Ausrichtung', width: 'Schwenkbereich', direction: 'Richtung', front: 'Vorne', back: 'Hinten',
      humidifier: 'Befeuchter', target: 'Zielfeuchte', automatic: 'automatisch', hardness: 'Wasserhärte', cleaning: 'Nächste Reinigung', cleaningLeft: 'Restzeit der Reinigung', night: 'Nacht', nightMode: 'Nachtmodus', timer: 'Ausschalten nach',
      filter: 'Filter', hepa: 'HEPA-Filter', carbon: 'Aktivkohlefilter', monitoring: 'Luft messen, wenn aus', updates: 'Automatische Updates', connection: 'Verbindung', reconnect: 'Neu verbinden',
      index: 'Index {n}', mostly: 'vor allem {s}', pollutants: 'Schadstoffe, letzte 24 Stunden', hcho: 'Formaldehyd', replace: 'Filter wechseln', lost: 'Nicht verbunden',
      offIn: 'Schaltet sich in {n} aus', replaceCarbon: 'Aktivkohlefilter wechseln',
      faults: { sys: 'Gerätefehler', pwr: 'Fehler der Stromversorgung', mflr: 'Motorfehler', tnke: 'Wassertank leer', tnkp: 'Wassertank prüfen', cldu: 'Befeuchter reinigen', etwd: 'Befeuchter braucht Wartung', aqs: 'Fehler des Luftsensors', temp: 'Fehler des Temperatursensors', humi: 'Fehler des Feuchtesensors', wifi: 'WLAN-Problem', filter: 'Filter prüfen', carbon: 'Aktivkohlefilter prüfen' },
      quality: ['Gut', 'Mäßig', 'Schlecht', 'Sehr schlecht', 'Extrem schlecht', 'Gefährlich'], airs: ['Gute Luft', 'Mäßige Luft', 'Schlechte Luft', 'Sehr schlechte Luft', 'Extrem schlechte Luft', 'Gefährliche Luft'],
      entity: 'Dyson-Ventilator oder -Luftreiniger', cSpeed: 'Geschwindigkeit', fanSpeed: 'Lüfterstufe', cMode: 'Modus', cIndex: 'Luftqualitätsindex', cFilter: 'Filterzustand', content: 'Standard: Geschwindigkeit und Luftqualität. Ein Problem steht an der Stelle der Luftqualität.',
      iconTap: 'Standard: schaltet den Dyson ein oder aus' },
    es: { modes: { auto: 'Auto', manual: 'Manual', normal: 'Manual', heat: 'Calor' }, waters: { soft: 'Blanda', medium: 'Media', hard: 'Dura' },
      states: { local: 'Local', cloud: 'Nube', breeze: 'Brisa', custom: 'Personalizada' },
      oscillation: 'Oscilación', air: 'Calidad del aire', sweep: 'Orientación y ángulo', aim: 'Orientación', width: 'Ángulo de giro', direction: 'Dirección', front: 'Delante', back: 'Detrás',
      humidifier: 'Humidificador', target: 'Humedad deseada', automatic: 'automática', hardness: 'Dureza del agua', cleaning: 'Próxima limpieza', cleaningLeft: 'Tiempo de limpieza restante', night: 'Noche', nightMode: 'Modo nocturno', timer: 'Apagar después de',
      filter: 'Filtro', hepa: 'Filtro HEPA', carbon: 'Filtro de carbón', monitoring: 'Medir el aire apagado', updates: 'Actualizaciones automáticas', connection: 'Conexión', reconnect: 'Reconectar',
      index: 'Índice {n}', mostly: 'sobre todo {s}', pollutants: 'Contaminantes, últimas 24 horas', hcho: 'Formaldehído', replace: 'Cambiar filtro', lost: 'Sin conexión',
      offIn: 'Se apaga en {n}', replaceCarbon: 'Cambiar filtro de carbón',
      faults: { sys: 'Fallo del dispositivo', pwr: 'Fallo de alimentación', mflr: 'Fallo del motor', tnke: 'Depósito de agua vacío', tnkp: 'Revisar depósito de agua', cldu: 'Limpiar humidificador', etwd: 'El humidificador necesita mantenimiento', aqs: 'Fallo del sensor de aire', temp: 'Fallo del sensor de temperatura', humi: 'Fallo del sensor de humedad', wifi: 'Problema de wifi', filter: 'Revisar filtro', carbon: 'Revisar filtro de carbón' },
      quality: ['Buena', 'Aceptable', 'Mala', 'Muy mala', 'Extremadamente mala', 'Peligrosa'], airs: ['Aire bueno', 'Aire aceptable', 'Aire malo', 'Aire muy malo', 'Aire pésimo', 'Aire peligroso'],
      entity: 'Ventilador o purificador Dyson', cSpeed: 'Velocidad', fanSpeed: 'Velocidad', cMode: 'Modo', cIndex: 'Índice de calidad del aire', cFilter: 'Vida del filtro', content: 'Por defecto: velocidad y calidad del aire. Un problema ocupa el lugar de la calidad del aire.',
      iconTap: 'Por defecto: enciende o apaga el Dyson' },
    fr: { modes: { auto: 'Auto', manual: 'Manuel', normal: 'Manuel', heat: 'Chauffage' }, waters: { soft: 'Douce', medium: 'Moyenne', hard: 'Dure' },
      states: { local: 'Local', cloud: 'Cloud', breeze: 'Brise', custom: 'Personnalisée' },
      oscillation: 'Oscillation', air: 'Qualité de l\'air', sweep: 'Orientation et angle', aim: 'Orientation', width: 'Angle de balayage', direction: 'Direction', front: 'Avant', back: 'Arrière',
      humidifier: 'Humidificateur', target: 'Humidité cible', automatic: 'automatique', hardness: 'Dureté de l\'eau', cleaning: 'Prochain nettoyage', cleaningLeft: 'Nettoyage restant', night: 'Nuit', nightMode: 'Mode nuit', timer: 'Éteindre après',
      filter: 'Filtre', hepa: 'Filtre HEPA', carbon: 'Filtre à charbon', monitoring: 'Mesurer l\'air à l\'arrêt', updates: 'Mises à jour automatiques', connection: 'Connexion', reconnect: 'Reconnecter',
      index: 'Indice {n}', mostly: 'surtout {s}', pollutants: 'Polluants, dernières 24 heures', hcho: 'Formaldéhyde', replace: 'Remplacer le filtre', lost: 'Non connecté',
      offIn: 'S\'éteint dans {n}', replaceCarbon: 'Remplacer le filtre à charbon',
      faults: { sys: 'Défaut de l\'appareil', pwr: 'Défaut d\'alimentation', mflr: 'Défaut du moteur', tnke: 'Réservoir d\'eau vide', tnkp: 'Vérifier le réservoir d\'eau', cldu: 'Nettoyer l\'humidificateur', etwd: 'Entretien de l\'humidificateur requis', aqs: 'Défaut du capteur d\'air', temp: 'Défaut du capteur de température', humi: 'Défaut du capteur d\'humidité', wifi: 'Problème de Wi-Fi', filter: 'Vérifier le filtre', carbon: 'Vérifier le filtre à charbon' },
      quality: ['Bonne', 'Correcte', 'Mauvaise', 'Très mauvaise', 'Extrêmement mauvaise', 'Dangereuse'], airs: ['Air bon', 'Air correct', 'Air mauvais', 'Air très mauvais', 'Air extrêmement mauvais', 'Air dangereux'],
      entity: 'Ventilateur ou purificateur Dyson', cSpeed: 'Vitesse', fanSpeed: 'Vitesse', cMode: 'Mode', cIndex: 'Indice de qualité de l\'air', cFilter: 'Durée de vie du filtre', content: 'Par défaut : vitesse et qualité de l\'air. Un problème prend la place de la qualité de l\'air.',
      iconTap: 'Par défaut : allume ou éteint le Dyson' },
    it: { modes: { auto: 'Auto', manual: 'Manuale', normal: 'Manuale', heat: 'Caldo' }, waters: { soft: 'Dolce', medium: 'Media', hard: 'Dura' },
      states: { local: 'Locale', cloud: 'Cloud', breeze: 'Brezza', custom: 'Personalizzata' },
      oscillation: 'Oscillazione', air: 'Qualità dell\'aria', sweep: 'Orientamento e ampiezza', aim: 'Orientamento', width: 'Ampiezza', direction: 'Direzione', front: 'Avanti', back: 'Dietro',
      humidifier: 'Umidificatore', target: 'Umidità desiderata', automatic: 'automatica', hardness: 'Durezza dell\'acqua', cleaning: 'Prossima pulizia', cleaningLeft: 'Pulizia rimanente', night: 'Notte', nightMode: 'Modalità notte', timer: 'Spegni dopo',
      filter: 'Filtro', hepa: 'Filtro HEPA', carbon: 'Filtro al carbone', monitoring: 'Misura l\'aria da spento', updates: 'Aggiornamenti automatici', connection: 'Connessione', reconnect: 'Riconnetti',
      index: 'Indice {n}', mostly: 'soprattutto {s}', pollutants: 'Inquinanti, ultime 24 ore', hcho: 'Formaldeide', replace: 'Sostituisci filtro', lost: 'Non connesso',
      offIn: 'Si spegne tra {n}', replaceCarbon: 'Sostituisci filtro al carbone',
      faults: { sys: 'Guasto del dispositivo', pwr: 'Guasto dell\'alimentazione', mflr: 'Guasto del motore', tnke: 'Serbatoio dell\'acqua vuoto', tnkp: 'Controlla il serbatoio dell\'acqua', cldu: 'Pulisci l\'umidificatore', etwd: 'L\'umidificatore richiede manutenzione', aqs: 'Guasto del sensore dell\'aria', temp: 'Guasto del sensore di temperatura', humi: 'Guasto del sensore di umidità', wifi: 'Problema Wi-Fi', filter: 'Controlla il filtro', carbon: 'Controlla il filtro al carbone' },
      quality: ['Buona', 'Discreta', 'Scarsa', 'Molto scarsa', 'Pessima', 'Pericolosa'], airs: ['Aria buona', 'Aria discreta', 'Aria scarsa', 'Aria molto scarsa', 'Aria pessima', 'Aria pericolosa'],
      entity: 'Ventilatore o purificatore Dyson', cSpeed: 'Velocità', fanSpeed: 'Velocità', cMode: 'Modalità', cIndex: 'Indice di qualità dell\'aria', cFilter: 'Durata del filtro', content: 'Predefinito: velocità e qualità dell\'aria. Un problema prende il posto della qualità dell\'aria.',
      iconTap: 'Predefinito: accende o spegne il Dyson' },
    nl: { modes: { auto: 'Auto', manual: 'Handmatig', normal: 'Handmatig', heat: 'Warmte' }, waters: { soft: 'Zacht', medium: 'Gemiddeld', hard: 'Hard' },
      states: { local: 'Lokaal', cloud: 'Cloud', breeze: 'Bries', custom: 'Aangepast' },
      oscillation: 'Zwenken', air: 'Luchtkwaliteit', sweep: 'Richting en bereik', aim: 'Richting', width: 'Zwenkbereik', direction: 'Kant', front: 'Voor', back: 'Achter',
      humidifier: 'Bevochtiger', target: 'Gewenste vochtigheid', automatic: 'automatisch', hardness: 'Waterhardheid', cleaning: 'Volgende reiniging', cleaningLeft: 'Resterende reiniging', night: 'Nacht', nightMode: 'Nachtmodus', timer: 'Uitschakelen na',
      filter: 'Filter', hepa: 'HEPA-filter', carbon: 'Koolstoffilter', monitoring: 'Lucht meten als uit', updates: 'Automatische updates', connection: 'Verbinding', reconnect: 'Opnieuw verbinden',
      index: 'Index {n}', mostly: 'vooral {s}', pollutants: 'Vervuiling, laatste 24 uur', hcho: 'Formaldehyde', replace: 'Filter vervangen', lost: 'Niet verbonden',
      offIn: 'Schakelt uit over {n}', replaceCarbon: 'Koolstoffilter vervangen',
      faults: { sys: 'Apparaatfout', pwr: 'Fout in de voeding', mflr: 'Motorfout', tnke: 'Watertank leeg', tnkp: 'Watertank controleren', cldu: 'Bevochtiger reinigen', etwd: 'Bevochtiger heeft onderhoud nodig', aqs: 'Fout van de luchtsensor', temp: 'Fout van de temperatuursensor', humi: 'Fout van de vochtsensor', wifi: 'Wifi-probleem', filter: 'Filter controleren', carbon: 'Koolstoffilter controleren' },
      quality: ['Goed', 'Redelijk', 'Slecht', 'Zeer slecht', 'Extreem slecht', 'Gevaarlijk'], airs: ['Goede lucht', 'Redelijke lucht', 'Slechte lucht', 'Zeer slechte lucht', 'Extreem slechte lucht', 'Gevaarlijke lucht'],
      entity: 'Dyson-ventilator of -luchtreiniger', cSpeed: 'Snelheid', fanSpeed: 'Snelheid', cMode: 'Modus', cIndex: 'Luchtkwaliteitsindex', cFilter: 'Levensduur filter', content: 'Standaard: snelheid en luchtkwaliteit. Een probleem komt op de plaats van de luchtkwaliteit.',
      iconTap: 'Standaard: schakelt de Dyson in of uit' },
  };
  // All problems of a Dyson, most urgent first.
  function readProblems({ hass, own, text, percent, filters, connection }) {
    if (connection && connection.state === 'disconnected') return [{ st: connection, icon: 'mdi:close-network-outline', name: text.lost }];
    const active = new Map();
    for (const e of own) {
      const st = hass.states[e.entity_id];
      if (!e.entity_id.startsWith('binary_sensor.') || st.attributes.device_class !== 'problem' || !isOn(st)) continue;
      // Some faults have no key for a translation, only their code.
      active.set(st.attributes.fault_code || (e.translation_key || e.entity_id).replace(/^fault_/, ''), st);
    }
    const life = (key) => filters.find((filter) => filter.key === key);
    const left = (filter) => (filter ? put(text.left, percent(filter.value)) : '');
    const carbon = life('carbon');
    if (carbon && carbon.value <= FILTER_LOW) active.set('carbon_filter', carbon.st);
    // The same thing said twice.
    if (active.has('filter_replacement')) { active.delete('fltr'); active.delete('hflr'); }
    if (active.has('carbon_filter')) active.delete('cflr');
    // This one sums up all faults, so it only matters for those without a sensor of their own.
    const errors = active.has('product_error') && active.get('product_error').attributes.errors;
    const unnamed = errors && Object.keys(errors).filter((code) => !own.some((e) => hass.states[e.entity_id].attributes.fault_code === code || e.translation_key === `fault_${code}`));
    if (unnamed && !unnamed.length) active.delete('product_error');

    const found = [];
    for (const { codes, text: key, icon, warning } of FAULTS) {
      const code = codes.find((one) => active.has(one));
      if (!code) continue;
      const st = active.get(code);
      if (code === 'filter_replacement') found.push({ warning, st, icon, name: text.replace, state: left(life('hepa')) });
      else if (code === 'carbon_filter') found.push({ warning, st, icon, name: text.replaceCarbon, state: left(carbon) });
      else found.push({ warning, st, icon, name: text.faults[key || code], state: code === 'product_error' && unnamed ? unnamed.join(', ') : '' });
      for (const one of codes) active.delete(one);
    }
    // Any that a later version of the integration adds.
    for (const st of active.values()) found.push({ st, icon: 'mdi:alert-circle', name: hass.formatEntityName(st, { type: 'entity' }) || st.entity_id });
    return bySeverity(found);
  }

  // Everything the card shows, from the fan alone: the other entities belong to the same device. The integration
  // gives each one a fixed key for its translations, which stays the same when somebody renames the entity.
  function readDyson(hass, config) {
    const { states, entities } = hass;
    const fan = states[config.entity];
    if (!fan) return { error: MISSING_ENTITY };
    const { device_id: device, platform } = entities[config.entity] || {};
    if (platform !== INTEGRATION) return { error: `${config.entity} is not a fan of the Dyson integration (hass_dyson)` };
    const members = Object.values(entities).filter((e) => e.device_id === device && !e.hidden);
    const own = members.filter((e) => states[e.entity_id]);
    const find = (domain, ...keys) => {
      const found = keys.flatMap((key) => own.filter((e) => e.translation_key === key && e.entity_id.startsWith(`${domain}.`)))
        .map((e) => states[e.entity_id]);
      return found.find(isKnown) || found[0];
    };
    const language = hass.locale ? hass.locale.language : hass.language;
    const text = textFor(language);
    const percent = (value) => formatNumber(value / 100, language, { style: 'percent' });

    const pollutants = POLLUTANTS.map((p) => ({ ...p, name: p.name || text[p.text], st: find('sensor', ...p.keys) })).filter((p) => p.st)
      .map((p) => { const value = numberOf(p.st); return { ...p, value, level: value === undefined ? undefined : levelOf(value, p.limits) }; });
    const category = find('sensor', 'aqi_category');
    const index = find('sensor', 'aqi');
    const at = category ? CATEGORIES.indexOf(category.state) : -1;
    const air = { index, category, pollutants, level: at < 0 ? undefined : at, main: find('sensor', 'dominant_pollutant') };
    air.color = at < 0 ? OFF : AIR_COLORS[at];

    const filters = [['hepa', find('sensor', 'hepa_filter_life', 'filter_life')], ['carbon', find('sensor', 'carbon_filter_life')]]
      .filter(([, st]) => st && numberOf(st) !== undefined).map(([key, st]) => ({ key, name: text[key], st, value: numberOf(st) }));
    const connection = find('sensor', 'connection_status');
    const problems = readProblems({ hass, own, text, percent, filters, connection });

    const on = isOn(fan);
    const speed = on ? fan.attributes.percentage : undefined;
    const mode = fan.attributes.preset_mode;
    const modeName = (value) => text.modes[value] || hass.formatEntityAttributeValue(fan, 'preset_mode', value);
    return {
      hass, text, language, percent, fan, on, speed, mode, modeName, air, filters, problems, connection,
      name: nameFor(hass, fan, config),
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
      ids: [config.entity, ...members.map((e) => e.entity_id)],
      structure: JSON.stringify([fan.attributes.supported_features, own.map((e) => [e.entity_id, e.translation_key]), filters.map((f) => f.st.entity_id)]),
    };
  }

  // Small models have "off" in the list of angles, the others in the fan.
  const hasOff = (oscillation) => !!oscillation && (oscillation.attributes.options || []).includes('off');
  const isMoving = (d) => (hasOff(d.oscillation) ? isKnown(d.oscillation) && d.oscillation.state !== 'off' : d.fan.attributes.oscillating === true);

  // The integration (0.41) offers these on all models, but those with Breeze ignore them, and Dyson's app does not have
  // them there. Such a wide range can still be set as the width.
  const NOT_WITH_BREEZE = ['180°', '350°'];

  // What the tile can say below its name. Anything else, such as an attribute, is left to Home Assistant.
  const STATE_CONTENT = { speed: 'cSpeed', air_quality: 'air', preset_mode: 'cMode', air_quality_index: 'cIndex', filter_life: 'cFilter', last_changed: 'cChanged' };
  const DEFAULT_CONTENT = ['speed', 'air_quality'];

  function stateContent(d, config) {
    const [problem] = problemsOnTile(d, config);
    const airPart = () => (problem ? problem.name : d.air.level === undefined ? undefined : d.text.airs[d.air.level]);
    const parts = { speed: () => d.speedText, air_quality: airPart,
      preset_mode: () => d.mode && d.modeName(d.mode),
      air_quality_index: () => (numberOf(d.air.index) === undefined ? undefined : put(d.text.index, d.hass.formatEntityState(d.air.index))),
      filter_life: () => (d.filters.length ? `${d.text.filter} ${d.percent(Math.min(...d.filters.map((f) => f.value)))}` : undefined) };
    if (d.gone) return [d.speedText];
    const chosen = [config.state_content || DEFAULT_CONTENT].flat();
    return chosen.map((key) => (parts[key] ? parts[key]() : { content: key })).filter(Boolean);
  }

  // ---------------------------------------------------------------- the editor form

  // Those of Home Assistant that fit a fan.
  const FEATURES = ['fan-speed', 'fan-preset-modes', 'fan-oscillate', 'fan-direction', 'toggle'];
  const DEFAULT_FEATURE = { type: 'fan-speed', style: 'slider' };

  const configForm = (text) => [
    { name: 'entity', required: true, selector: { entity: { filter: { domain: 'fan', integration: INTEGRATION } } } },
    contentSection(text),
    interactionsSection(),
  ];

  // ---------------------------------------------------------------- controls of the pop-up

  // Home Assistant's slider. A scrolling area, like that of a pop-up, cuts off the slider's own bubble with the value,
  // so this one is a popover, which is drawn above everything.
  class Slider extends Control {
    constructor(onChange, format) {
      super(onChange);
      this.format = format;
      this.node = el('ha-control-slider', '', { tooltipMode: 'never' });
      this.bubble = new Bubble();
      this.root.append(this.node, this.bubble.root);
      this.node.addEventListener('slider-moved', (ev) => {
        const { value } = ev.detail;
        this.moving = value !== undefined;
        if (this.moving && this.onShow) this.onShow(value);
        if (this.moving) this._showBubble(value);
        else {
          this.bubble.hide();
          // Nothing chosen: the movement was canceled.
          queueMicrotask(() => { if (!this.moving && this.last) this.update(this.last); });
        }
      });
      this.node.addEventListener('value-changed', (ev) => {
        this.moving = false;
        this.bubble.hide();
        const value = Number(ev.detail.value);
        if (Number.isFinite(value)) this.choose(value);
      });
    }

    _showBubble(value) {
      const { min, max } = this.node;
      const box = this.node.getBoundingClientRect();
      const handle = box.height / 4 + 4;
      const part = (clamp(value, min, max) - min) / (max - min);
      const x = handle / 2 + (getComputedStyle(this.root).direction === 'rtl' ? 1 - part : part) * (box.width - handle);
      this.bubble.show(box.left + x, box.top, this.format(Math.round(value)));
    }

    show(value, { min, max, step }) {
      Object.assign(this.node, { min, max, step, showHandle: value !== undefined });
      if (this.moving) return;
      this.node.value = value;
      if (this.onShow) this.onShow(value);
    }
  }

  // The slider with a button at each end for exact values. Holding a button keeps counting.
  class ExactSlider extends Slider {
    constructor(onChange, format) {
      super(onChange, format);
      this.root.classList.add('wide');
      this.less = this._button('mdi:minus', -1);
      this.more = this._button('mdi:plus', 1);
      this.root.prepend(this.less);
      this.node.after(this.more);
    }

    _button(icon, direction) {
      const button = el('ha-control-button');
      button.append(el('ha-icon', '', { icon }));
      const count = () => {
        const { min, max, step } = this.last;
        const value = clamp((this.value === undefined ? min : this.value) + direction * step, min, max);
        if (value !== this.value) this.choose(value, 700);
      };
      let timer;
      let counted;
      const stop = () => { clearTimeout(timer); clearInterval(timer); };
      button.addEventListener('pointerdown', () => {
        stop();
        counted = false;
        timer = setTimeout(() => { counted = true; timer = setInterval(count, 80); }, 400);
      });
      for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, stop);
      button.addEventListener('contextmenu', (ev) => ev.preventDefault());
      button.addEventListener('click', () => { if (!counted) count(); counted = false; });
      return button;
    }

    show(value, v) {
      super.show(value, v);
      this.less.label = `${v.name} −`;
      this.more.label = `${v.name} +`;
      this.less.disabled = !!v.gone || value === v.min;
      this.more.disabled = !!v.gone || value === v.max;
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
  class Graph extends Native {
    constructor() { super({ type: 'trend-graph', hours_to_show: 24 }, 'graph'); }

    update(v) {
      this.root.hidden = isGone(v.hass.states[v.id]);
      super.update(v);
    }
  }

  // The air quality index of the last 24 hours. Home Assistant's own small graph has one color and no values to look up.
  // This one has the color of the air quality at each moment, and shows the values under a finger or mouse.
  const DAY = 24 * 60 * 60 * 1000;
  const STEPS = 288; // One point for every five minutes.
  const HEIGHT = 96;
  class AirGraph {
    constructor() {
      this.root = el('div', 'air-graph', { tabIndex: 0, role: 'slider', ariaValueMin: '0', ariaValueMax: String(STEPS - 1) });
      this.bubble = new Bubble();
      this.drawing = el('div');
      this.root.append(this.drawing, this.line = el('div', 'line', { hidden: true }), this.dot = el('div', 'dot', { hidden: true }), this.bubble.root);
      const follow = (ev) => {
        const { left, width } = this.root.getBoundingClientRect();
        this._point(Math.round(((ev.clientX - left) / width) * (STEPS - 1)));
      };
      this.root.addEventListener('pointerdown', follow);
      this.root.addEventListener('pointermove', follow);
      for (const type of ['pointerleave', 'pointercancel', 'blur']) this.root.addEventListener(type, () => this._point());
      this.root.addEventListener('keydown', (ev) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, PageDown: -12, PageUp: 12, Home: -STEPS, End: STEPS }[ev.key];
        if (!step) return;
        ev.preventDefault();
        this._point((this.at === undefined ? STEPS - 1 : this.at) + step);
      });
    }

    update(d) {
      this.d = d;
      const { hass, text, air: { index } } = d;
      this.root.ariaLabel = text.air;
      if (!this.states) {
        this.states = [];
        const now = Date.now();
        hass.callWS({ type: 'history/history_during_period', start_time: new Date(now - DAY).toISOString(), end_time: new Date(now).toISOString(),
          entity_ids: [index.entity_id], minimal_response: true, no_attributes: true, significant_changes_only: false }).then((found) => {
          const old = (found[index.entity_id] || []).map(({ s: state, lu, lc }) => ({ time: (lu || lc) * 1000, value: Number.parseFloat(state) }));
          this.states = [...old, ...this.states.filter(({ time }) => !old.length || time > old[old.length - 1].time)];
          this._draw();
        }, () => { this.root.hidden = true; });
      }
      const time = Date.parse(index.last_updated);
      const last = this.states[this.states.length - 1];
      if (!last || time > last.time) this.states.push({ time, value: Number.parseFloat(index.state) });
      this._draw();
    }

    // The average of each step. Undefined while the Dyson was not reachable.
    _average() {
      this.start = Date.now() - DAY;
      const sums = Array.from({ length: STEPS }, () => [0, 0]);
      this.states.forEach(({ time, value }, i) => {
        if (!Number.isFinite(value)) return;
        const from = Math.max(0, ((time - this.start) / DAY) * STEPS);
        const to = i + 1 < this.states.length ? ((this.states[i + 1].time - this.start) / DAY) * STEPS : STEPS;
        for (let step = Math.floor(from); step < Math.min(to, STEPS); step += 1) {
          const part = Math.min(to, step + 1) - Math.max(from, step);
          sums[step][0] += value * part;
          sums[step][1] += part;
        }
      });
      return sums.map(([sum, parts]) => (parts > 0 ? sum / parts : undefined));
    }

    _draw() {
      this.values = this._average();
      const known = this.values.filter((value) => value !== undefined);
      if (!known.length) { this.drawing.replaceChildren(); return; }
      const lowest = Math.min(...known);
      // Without a least height, small changes of good air would look dramatic.
      const range = Math.max(20, Math.max(...known) - lowest);
      this.height = (value) => HEIGHT - 4 - ((value - lowest) / range) * (HEIGHT - 8);
      // One part for each time without a gap.
      const parts = [];
      this.values.forEach((value, i) => {
        if (value === undefined) return;
        if (i === 0 || this.values[i - 1] === undefined) parts.push([]);
        parts[parts.length - 1].push([i, this.height(value).toFixed(1)]);
      });
      // The colors change at fixed heights, so a gradient with hard edges does it.
      const edges = [HEIGHT, ...INDEX_LIMITS.map((limit) => clamp(this.height(limit - 0.5), 0, HEIGHT)), 0];
      const stops = AIR_COLORS.flatMap((color, i) => [edges[i], edges[i + 1]].map((y) => `<stop offset="${1 - y / HEIGHT}" style="stop-color: ${color}"/>`));
      const shapes = parts.map((points) => {
        const line = points.map((point) => point.join()).join(' ');
        return `<polygon points="${points[0][0]},${HEIGHT} ${line} ${points[points.length - 1][0]},${HEIGHT}"/><polyline points="${line}"/>`;
      });
      this.drawing.innerHTML = `<svg viewBox="0 0 ${STEPS - 1} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
        <linearGradient id="air" gradientUnits="userSpaceOnUse" x1="0" y1="${HEIGHT}" x2="0" y2="0">${stops.join('')}</linearGradient>${shapes.join('')}</svg>`;
      if (this.at !== undefined) this._point(this.at);
    }

    // Shows one moment, or nothing.
    _point(step) {
      this.at = step === undefined || !this.values ? undefined : clamp(step, 0, STEPS - 1);
      const value = this.at === undefined ? undefined : this.values[this.at];
      this.line.hidden = this.dot.hidden = value === undefined;
      if (value === undefined) { this.bubble.hide(); return; }
      const { hass, text } = this.d;
      const time = clockTime(hass, this.start + ((this.at + 0.5) / STEPS) * DAY);
      const index = Math.round(value);
      const level = levelOf(index, INDEX_LIMITS);
      const { left, top, width } = this.root.getBoundingClientRect();
      const x = (this.at / (STEPS - 1)) * width;
      this.line.style.left = this.dot.style.left = `${x}px`;
      this.dot.style.top = `${this.height(value)}px`;
      this.dot.style.background = AIR_COLORS[level];
      this.root.ariaValueNow = String(this.at);
      this.root.ariaValueText = `${time} · ${put(text.index, decimal(index, hass.locale))} · ${text.quality[level]}`;
      this.bubble.show(left + x, top, this.root.ariaValueText);
    }
  }

  // The Dyson from above, with the part of the room it blows into. Only a picture: the sliders below it set the values.
  const CENTER = 140;
  const RING = 108;
  // 180° is straight ahead, which is down in the picture, towards the person in front of it.
  const place = (degrees, radius) => {
    const angle = ((degrees - 180) * Math.PI) / 180;
    return `${(CENTER - radius * Math.sin(angle)).toFixed(1)} ${(CENTER + radius * Math.cos(angle)).toFixed(1)}`;
  };
  class SweepPicture {
    constructor(back) {
      this.root = el('div', 'sweep', { ariaHidden: 'true' });
      const ticks = Array.from({ length: 36 }, (_, i) => `M${place(i * 10, i % 9 ? 91 : 88)}L${place(i * 10, 95)}`).join('');
      this.root.innerHTML = `<svg viewBox="0 0 ${2 * CENTER} ${2 * CENTER}"><circle class="ring" cx="${CENTER}" cy="${CENTER}" r="${RING}"/><path class="ticks" d="${ticks}"/>
        <path class="area"/><path class="arc"/><circle class="middle" cx="${CENTER}" cy="${CENTER}" r="26"/></svg><ha-icon icon="mdi:fan"></ha-icon>`;
      this.root.append(el('span', '', { textContent: back }));
    }

    update({ color }) { this.root.style.setProperty('--color', color); }

    set(values) {
      Object.assign(this, values);
      if (this.aim === undefined || this.width === undefined) return;
      const { min, max } = this.limits;
      // At the ends of its range, the Dyson moves the whole area instead of making it narrower.
      const low = clamp(this.aim - this.width / 2, min, Math.max(min, max - this.width));
      const high = low + this.width;
      const shape = (radius) => `${place(low, radius)}A${radius} ${radius} 0 ${this.width > 180 ? 1 : 0} 1 ${place(high, radius)}`;
      this.root.querySelector('.area').setAttribute('d', `M${CENTER} ${CENTER}L${shape(96)}Z`);
      // An arc without length would not be drawn, but a line without length is a dot.
      this.root.querySelector('.arc').setAttribute('d', this.width < 1 ? `M${place(low, RING)}h0` : `M${shape(RING)}`);
    }
  }

  // ---------------------------------------------------------------- the pop-up

  class DysonDialog extends PagesDialog {
    // One topic alone, or the first page if this Dyson does not have it.
    _pages(d) {
      const { text, air, aim, width, humidifier } = d;
      return { air_quality: (air.category || air.pollutants.length) && [this._airPage, text.air], aim: (aim || width) && [this._sweepPage, text.sweep],
        humidifier: humidifier && [this._humidifierPage, text.humidifier], settings: (d.night || d.timer || d.monitoring || d.updates || d.reconnect) && [this._settingsPage, text.settings],
        device: (d.filters.length || d.firmware || d.connection) && [this._devicePage, text.device] };
    }

    _numberLine(st, key, name, onShow) {
      const id = st.entity_id;
      const unit = st.attributes.unit_of_measurement || '';
      const format = (value) => `${decimal(value, this._d.hass.locale)}${unit === '°' ? '' : ' '}${unit}`;
      const slider = new ExactSlider((value) => this._call('number', 'set_value', { entity_id: id, value }), format);
      const line = this._line(id, slider, (d) => {
        const { min, max, step } = d[key].attributes;
        const value = numberOf(d[key]);
        return { name, icon: key === 'aim' ? 'mdi:crosshairs' : 'mdi:angle-acute', state: value === undefined ? undefined : format(value), control: { value, min, max, step, gone: isGone(d[key]) } };
      });
      // The number below the name follows the slider and the buttons right away.
      slider.onShow = (value) => {
        if (value !== undefined) line.row.state.textContent = format(Math.round(value));
        if (onShow) onShow(value);
      };
      line.root.classList.add('two-rows');
      return line;
    }

    _speedRow() {
      const id = this._d.fan.entity_id;
      const slider = new Slider((value) => this._call('fan', 'set_percentage', { entity_id: id, percentage: value }), (value) => this._d.percent(value));
      const toggle = () => {
        if (isKnown(this._d.fan)) this._call('fan', this._d.on ? 'turn_off' : 'turn_on', { entity_id: id });
      };
      const line = this._row({ control: slider, onInfo: { tap: () => this._openDetails(id) }, onIcon: { tap: toggle } }, (d) => ({
        iconLabel: d.hass.localize('ui.card.tile.icon_toggle', { name: d.name }) || d.name,
        name: d.text.fanSpeed, entity: d.fan, icon: this.params.config.icon, color: d.on ? d.color : OFF,
        state: d.on && d.air.level !== undefined ? d.text.airs[d.air.level] : d.hass.formatEntityState(d.fan),
        control: { value: d.gone ? undefined : d.speed, min: 0, max: 100, step: d.fan.attributes.percentage_step || 1, gone: d.gone },
      }));
      const heading = sliderHeading(line.row, toggle);
      slider.onShow = (value) => { heading.level.textContent = Number.isFinite(value) ? this._d.percent(Math.round(value)) : '—'; };
      return { root: line.root, update: (d) => {
        line.update(d);
        heading.power(line.row.last.iconLabel, isKnown(d.fan));
        const index = d.on && numberOf(d.air.index) !== undefined && put(d.text.index, d.hass.formatEntityState(d.air.index));
        heading.update(index, d.mode || d.fan.attributes.preset_modes?.length ? d.text.mode : undefined, !d.gone && d.mode && d.modeName(d.mode));
      } };
    }

    _modeRow() {
      const id = this._d.fan.entity_id;
      const icons = { auto: 'mdi:fan-auto', manual: 'mdi:hand-back-right-outline', heat: 'mdi:heat-wave' };
      const choice = new Choice((value) => this._call('fan', 'set_preset_mode', { entity_id: id, preset_mode: value }));
      return this._row({ control: choice, onInfo: { tap: () => this._openDetails(id) } }, (d) => ({
        name: d.text.mode, icon: icons[d.mode] || 'mdi:fan', color: d.on ? d.color : OFF,
        control: { value: d.mode, gone: d.gone, options: (d.fan.attributes.preset_modes || []).map((value) => ({ value, label: d.modeName(value), icon: icons[value] })) },
      }));
    }

    // Home Assistant has on and off in the fan and the angle in a list of its own. Here they are one menu.
    _oscillationRow() {
      const { fan, oscillation } = this._d;
      const id = fan.entity_id;
      const inList = hasOff(oscillation);
      const oscillate = (oscillating) => this._call('fan', 'oscillate', { entity_id: id, oscillating });
      const onIcon = { tap: () => oscillate(!isMoving(this._d)) };
      const onInfo = { tap: () => this._openDetails(oscillation ? oscillation.entity_id : id) };
      const base = (d) => ({ name: d.text.oscillation,
        state: numberOf(d.aim) !== undefined ? `${d.text.aim} ${d.aim.state}°` : undefined,
        icon: isMoving(d) ? 'mdi:arrow-oscillating' : 'mdi:arrow-oscillating-off', color: isMoving(d) ? d.color : OFF });
      if (!oscillation) {
        return this._row({ onIcon, onInfo, control: new Switch(oscillate, 'mdi:arrow-oscillating', 'mdi:arrow-oscillating-off') },
          (d) => ({ ...base(d), control: { value: isMoving(d), gone: d.gone, color: d.color } }));
      }
      const menu = new Menu((value) => {
        if (value === 'off' && !inList) oscillate(false);
        else this._call('select', 'select_option', { entity_id: oscillation.entity_id, option: value });
      });
      return this._row({ onIcon, onInfo, control: menu }, (d) => {
        const { options = [] } = d.oscillation.attributes;
        const missing = options.includes('breeze') ? NOT_WITH_BREEZE : [];
        // The integration also reports a width of 180° as this preset.
        const state = missing.includes(d.oscillation.state) ? 'custom' : d.oscillation.state;
        const label = (value) => (value === 'off' ? d.text.off : d.text.states[value] || d.hass.formatEntityState(d.oscillation, value));
        // "Custom" is only what the sliders have set, not something to choose.
        const values = [...(inList ? [] : ['off']), ...options.filter((o) => !missing.includes(o) && (o !== 'custom' || state === 'custom'))];
        return { ...base(d), control: { value: isMoving(d) ? state : 'off', gone: d.gone || isGone(d.oscillation), options: values.map((value) => ({ value, label: label(value) })) } };
      });
    }

    _directionRow() {
      const id = this._d.fan.entity_id;
      const choice = new Choice((value) => this._call('fan', 'set_direction', { entity_id: id, direction: value }));
      return this._row({ control: choice, onInfo: { tap: () => this._openDetails(id) } }, (d) => {
        const { direction } = d.fan.attributes;
        return {
          name: d.text.direction, icon: direction === 'reverse' ? 'mdi:rotate-left' : 'mdi:rotate-right', color: d.on ? d.color : OFF,
          control: { value: direction, gone: d.gone,
            options: [{ value: 'forward', label: d.text.front, icon: 'mdi:rotate-right' }, { value: 'reverse', label: d.text.back, icon: 'mdi:rotate-left' }] },
        };
      });
    }

    _mainPage(d) {
      const { text } = d;
      const has = (flag) => (d.fan.attributes.supported_features & flag) !== 0;
      const SPEED = 1; const OSCILLATE = 2; const DIRECTION = 4; const PRESET = 8;
      const settings = (now) => this._settingsPage(now);
      const timer = d.timer && this._link(text.settings, settings, (now) => {
        const left = numberOf(now.timer);
        return { name: put(text.offIn, formatMinutes(left || 0, now.language)), icon: 'mdi:timer-outline', hidden: !now.on || !left };
      });
      const motion = has(OSCILLATE) || d.oscillation ? this._oscillationRow() : undefined;
      const sweep = motion && (d.aim || d.width) && this._sweepControls(d, motion);
      const links = [];
      // Some models expose angles without an oscillation control.
      if (!motion && (d.aim || d.width)) links.push(this._link(text.sweep, (now) => this._sweepPage(now), () => ({
        name: text.sweep, icon: 'mdi:crosshairs',
      })));
      if (d.air.category || d.air.pollutants.length) {
        links.push(this._link(text.air, (now) => this._airPage(now), (now) => ({
          name: now.air.level === undefined ? text.air : text.airs[now.air.level], icon: 'mdi:air-filter', color: now.air.color,
          state: numberOf(now.air.index) === undefined ? undefined : put(text.index, now.hass.formatEntityState(now.air.index)),
          control: { id: d.air.index && d.air.index.entity_id },
        }), d.air.index && hasHistory(d.hass) && new Graph()));
      }
      if (d.humidifier) {
        links.push(this._link(text.humidifier, (now) => this._humidifierPage(now), (now) => ({
          name: text.humidifier, entity: now.humidifier, icon: isOn(now.humidifier) ? 'mdi:air-humidifier' : 'mdi:air-humidifier-off', color: isOn(now.humidifier) ? WATER : OFF,
          state: [now.hass.formatEntityState(now.humidifier), isOn(now.humidifier) && now.percent(now.humidifier.attributes.humidity)],
        })));
      }
      const pages = this._pages(d);
      if (pages.settings) links.push(this._link(text.settings, settings, (now) => ({
        name: text.settings, icon: 'mdi:cog', state: isOn(now.night) && text.nightMode,
      })));
      if (pages.device) links.push(this._link(text.device, (now) => this._devicePage(now), (now) => ({
        name: text.device, icon: 'mdi:information-outline',
        state: now.filters.length && `${text.filter} ${now.percent(Math.min(...now.filters.map((f) => f.value)))}`,
      })));
      const controls = [has(PRESET) && this._modeRow(), motion, sweep, has(DIRECTION) && this._directionRow()].filter(Boolean);
      return { rows: [...this._problemRows(FAULTS.length + 1), timer, has(SPEED) && this._speedRow(),
        has(SPEED) && controls.length && { root: el('hr') }, ...controls,
        links.length && { root: el('hr') }, ...links].filter(Boolean) };
    }

    _airPage(d) {
      const { text } = d;
      const list = [];
      if (d.air.category) {
        list.push(this._row({ onInfo: { tap: () => this._openDetails((d.air.index || d.air.category).entity_id) } }, (now) => ({
          name: now.air.level === undefined ? text.air : text.quality[now.air.level], icon: 'mdi:air-filter', color: now.air.color,
          state: [numberOf(now.air.index) !== undefined && put(text.index, now.hass.formatEntityState(now.air.index)), isKnown(now.air.main) && put(text.mostly, now.hass.formatEntityState(now.air.main))],
        })));
      }
      if (d.air.index && hasHistory(d.hass)) {
        const graph = new AirGraph();
        list.push({ root: graph.root, update: (now) => graph.update(now) });
      }
      if (d.air.pollutants.length) {
        list.push(this._title(text.pollutants), ...d.air.pollutants.map(({ id, st }) => this._row(
          { control: hasHistory(d.hass) ? new Graph() : undefined, onInfo: { tap: () => this._openDetails(st.entity_id) } },
          (now) => {
            const p = now.air.pollutants.find((one) => one.id === id) || { st };
            return { name: p.name, icon: p.icon, color: p.level === undefined ? OFF : AIR_COLORS[p.level],
              state: [now.hass.formatEntityState(p.st), p.level !== undefined && text.quality[p.level]], control: { id: st.entity_id } };
          },
        )));
      }
      return { rows: list };
    }

    // A separate disclosure keeps the label, power icon and preset independently operable.
    _sweepControls(d, motion) {
      const root = el('div', 'page lines sweep-controls', { id: 'sweep-controls', hidden: true });
      const button = el('ha-icon-button', 'sweep-toggle', { label: d.text.sweep, ariaExpanded: 'false' });
      button.setAttribute('aria-controls', root.id);
      const arrow = el('ha-icon', '', { icon: 'mdi:chevron-down' });
      button.append(arrow);
      motion.root.classList.add('oscillation');
      motion.root.querySelector('.content').append(button);
      const { rows } = this._sweepPage(d);
      root.append(...rows.map((entry) => entry.root));
      button.onclick = () => {
        root.hidden = !root.hidden;
        button.ariaExpanded = String(!root.hidden);
        arrow.icon = root.hidden ? 'mdi:chevron-down' : 'mdi:chevron-up';
      };
      return { root, update: (now) => rows.forEach((entry) => entry.update(now)) };
    }

    _sweepPage(d) {
      const { text, aim, width } = d;
      const picture = aim && width && new SweepPicture(text.back);
      if (picture) picture.limits = aim.attributes;
      const show = (key) => picture && ((value) => picture.set({ [key]: value }));
      return { lines: true, rows: [picture && { root: picture.root, update: (now) => picture.update({ color: isMoving(now) ? now.color : OFF }) },
        aim && this._numberLine(aim, 'aim', text.aim, show('aim')), width && this._numberLine(width, 'width', text.width, show('width'))].filter(Boolean) };
    }

    _humidifierPage(d) {
      const { text, humidifier } = d;
      const id = humidifier.entity_id;
      const list = [this._switchLine(humidifier.entity_id, 'mdi:air-humidifier', 'mdi:air-humidifier-off', text.humidifier, { color: WATER })];
      if ((humidifier.attributes.available_modes || []).length) {
        const icons = { auto: 'mdi:refresh-auto', normal: 'mdi:water-percent' };
        list.push(this._line(id, new Choice((mode) => this._call('humidifier', 'set_mode', { entity_id: id, mode })), (now) => ({
          name: text.mode, icon: 'mdi:refresh-auto', color: WATER,
          control: { value: now.humidifier.attributes.mode, gone: !isOn(now.humidifier),
            options: [...humidifier.attributes.available_modes].sort().map((value) => ({ value, icon: icons[value],
              label: text.modes[value] || now.hass.formatEntityAttributeValue(now.humidifier, 'mode', value) })) },
        })));
      }
      list.push(this._line(id, new Slider((humidity) => this._call('humidifier', 'set_humidity', { entity_id: id, humidity }), (value) => this._d.percent(value)), (now) => {
        const { humidity, min_humidity: min, max_humidity: max, target_humidity_step: step } = now.humidifier.attributes;
        // In auto mode, the Dyson chooses the target itself and ignores any other. When off, there is nothing to aim for.
        const auto = now.humidifier.attributes.mode === 'auto';
        return { name: text.target, icon: 'mdi:water-percent', color: WATER, state: [humidity && now.percent(humidity), auto && text.automatic],
          // The Dyson knows steps of 10 %.
          control: { value: humidity, min, max, step: step || 10, gone: auto || !isOn(now.humidifier) } };
      }));
      if (d.hardness) {
        const select = d.hardness.entity_id;
        list.push(this._line(select, new Menu((option) => this._call('select', 'select_option', { entity_id: select, option })), (now) => ({
          name: text.hardness, icon: 'mdi:water', color: WATER,
          control: { value: now.hardness.state, gone: isGone(now.hardness), options: (now.hardness.attributes.options || []).map((value) => ({ value, label: text.waters[value.toLowerCase()] || now.hass.formatEntityState(now.hardness, value) })) },
        })));
      }
      if (d.cleaning) {
        list.push(this._line(d.cleaning.entity_id, undefined, (now) => {
          const hours = numberOf(now.cleaning);
          const inDays = () => new Intl.RelativeTimeFormat(now.language, { numeric: 'auto' }).format(Math.round(hours / 24), 'day');
          return { name: text.cleaning, icon: 'mdi:spray-bottle', state: hours >= 48 ? inDays() : now.hass.formatEntityState(now.cleaning) };
        }));
      }
      // Before a cleaning, the Dyson reports how long it will take. That is no time left yet.
      if (d.cleaningLeft) {
        list.push(this._line(d.cleaningLeft.entity_id, undefined, (now) => ({ name: text.cleaningLeft, icon: 'mdi:timer-sand', hidden: !numberOf(now.cleaningLeft) || numberOf(now.cleaning) > 0, state: now.hass.formatEntityState(now.cleaningLeft) })));
      }
      return { lines: true, rows: list };
    }

    _settingsPage(d) {
      const { text } = d;
      const list = [];
      const night = [];
      if (d.night) night.push(this._switchLine(d.night.entity_id, 'mdi:weather-night', 'mdi:weather-sunny', text.nightMode));
      if (d.timer) {
        const id = d.timer.entity_id;
        night.push(this._line(id, new Menu((value) => this._call('number', 'set_value', { entity_id: id, value: Number(value) })), (now) => {
          const left = numberOf(now.timer) || 0;
          // While it runs, the time that is left is one more entry.
          const times = [...new Set([15, 30, 60, 120, 240, 480, ...(left ? [left] : [])])].sort((a, b) => a - b);
          return { name: text.timer, icon: 'mdi:timer-outline', control: { value: String(left), gone: isGone(now.timer), options: [{ value: '0', label: text.off },
            ...times.map((minutes) => ({ value: String(minutes), label: formatMinutes(minutes, now.language) }))] } };
        }));
      }
      if (night.length) list.push(this._title(text.night), ...night);
      if (night.length && (d.monitoring || d.updates || d.reconnect)) list.push({ root: el('hr') });
      if (d.monitoring) list.push(this._switchLine(d.monitoring.entity_id, 'mdi:eye', 'mdi:eye-off', text.monitoring));
      if (d.updates) list.push(this._switchLine(d.updates.entity_id, 'mdi:package-up', 'mdi:package', text.updates));
      if (d.reconnect) {
        const button = el('ha-control-button', '', { label: text.reconnect, onclick: () => this._call('button', 'press', { entity_id: d.reconnect.entity_id }) });
        button.append(el('ha-icon', '', { icon: 'mdi:wifi-sync' }));
        const root = el('div', 'control');
        root.append(button);
        list.push(this._line(d.reconnect.entity_id, { root, update: ({ gone }) => { button.disabled = gone; } }, (now) => ({ name: text.reconnect, icon: 'mdi:wifi-sync', control: { gone: isGone(now.reconnect) } })));
      }
      return { lines: true, rows: list };
    }

    _devicePage(d) {
      const { text } = d;
      const list = [];
      d.filters.forEach((filter, i) => list.push(this._line(filter.st.entity_id, new Bar(), (now) => {
        const { name, value } = now.filters[i] || filter;
        return { name, icon: 'mdi:air-filter', state: now.percent(value), color: value < 10 ? RED : value < 25 ? AIR_COLORS[2] : AIR_COLORS[0], control: { value } };
      })));
      if (d.firmware) list.push(this._line(d.firmware.entity_id, undefined, (now) => ({ name: text.firmware, icon: 'mdi:package-up', state: isOn(now.firmware) ? text.update : isKnown(now.firmware) ? text.upToDate : now.hass.formatEntityState(now.firmware) })));
      if (d.connection) {
        list.push(this._line(d.connection.entity_id, undefined, (now) => ({ name: text.connection, icon: 'mdi:wifi',
          state: [now.connection.state === 'disconnected' ? text.lost : text.states[now.connection.state] || now.hass.formatEntityState(now.connection), isKnown(now.signal) && now.hass.formatEntityState(now.signal)].filter(Boolean).join(' · ') })));
      }
      return { lines: true, columns: true, rows: list };
    }
  }

  // ---------------------------------------------------------------- the tile

  class DysonTile extends WithDeepLink(BaseTile) {
    static domain = 'fan';

    static example = 'a Dyson fan, for example fan.living_room';

    static controls = ['fan-speed', 'fan-preset-modes', 'toggle', 'select-options', 'trend-graph'];

    static getConfigElement() { return el('dyson-tile-editor'); }

    static getStubConfig(hass) {
      const fan = Object.values(hass.entities).find((e) => e.platform === INTEGRATION && e.entity_id.startsWith('fan.'));
      return { entity: fan ? fan.entity_id : '' };
    }

    toggle() { this.call('fan', this.data.on ? 'turn_off' : 'turn_on', { entity_id: this._config.entity }); }

    static iconAction = 'toggle';

    _pressIcon() { this.toggle(); }

    _read(hass, config) { return readDyson(hass, config); }

    _look(d) {
      return {
        entity: d.fan, icon: this._config.icon, color: d.on ? d.color : OFF,
      };
    }
  }

  // ---------------------------------------------------------------- the editor

  class DysonTileEditor extends TileEditor {
    _sections() {
      const text = this._text;
      this._labels = fieldTexts(text, {}, { icon_tap_action: text.iconTap });
      this._forms = [this._form(configForm(text), (value) => this._change(this._clean(value)))];
      return this._forms;
    }

    _fill() { this._forms[0].data = this._shown(this._config); }
  }

  if (customElements.get('dyson-tile')) return;
  customElements.define('dyson-tile-editor', DysonTileEditor);
  customElements.define('dyson-tile-dialog', DysonDialog);
  customElements.define('dyson-tile', DysonTile);
  listenForOpening('dyson_tile', watchers);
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
