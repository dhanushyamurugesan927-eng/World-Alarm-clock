/* ==========================================================================
   World Clock and Alarm — Core Application Logic (Vanilla JS)
   ========================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "world_clock_alarm_state_v1";
  const LOCAL_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // Curated popular cities for instant browsing & nice display labels
  const CURATED_CITIES = [
    { city: "New Delhi", region: "India", tz: "Asia/Kolkata" },
    { city: "London", region: "United Kingdom", tz: "Europe/London" },
    { city: "New York", region: "United States", tz: "America/New_York" },
    { city: "San Francisco", region: "United States", tz: "America/Los_Angeles" },
    { city: "Chicago", region: "United States", tz: "America/Chicago" },
    { city: "Tokyo", region: "Japan", tz: "Asia/Tokyo" },
    { city: "Sydney", region: "Australia", tz: "Australia/Sydney" },
    { city: "Singapore", region: "Singapore", tz: "Asia/Singapore" },
    { city: "Dubai", region: "United Arab Emirates", tz: "Asia/Dubai" },
    { city: "Paris", region: "France", tz: "Europe/Paris" },
    { city: "Berlin", region: "Germany", tz: "Europe/Berlin" },
    { city: "Zurich", region: "Switzerland", tz: "Europe/Zurich" },
    { city: "Toronto", region: "Canada", tz: "America/Toronto" },
    { city: "São Paulo", region: "Brazil", tz: "America/Sao_Paulo" },
    { city: "Seoul", region: "South Korea", tz: "Asia/Seoul" },
    { city: "Hong Kong", region: "China", tz: "Asia/Hong_Kong" },
    { city: "Shanghai", region: "China", tz: "Asia/Shanghai" },
    { city: "Auckland", region: "New Zealand", tz: "Pacific/Auckland" },
    { city: "Cairo", region: "Egypt", tz: "Africa/Cairo" },
    { city: "Johannesburg", region: "South Africa", tz: "Africa/Johannesburg" },
    { city: "Istanbul", region: "Turkey", tz: "Europe/Istanbul" },
    { city: "Bangkok", region: "Thailand", tz: "Asia/Bangkok" },
    { city: "Jakarta", region: "Indonesia", tz: "Asia/Jakarta" },
    { city: "Honolulu", region: "United States", tz: "Pacific/Honolulu" },
    { city: "Mexico City", region: "Mexico", tz: "America/Mexico_City" },
    { city: "Amsterdam", region: "Netherlands", tz: "Europe/Amsterdam" },
    { city: "Stockholm", region: "Sweden", tz: "Europe/Stockholm" },
    { city: "UTC", region: "Coordinated Universal Time", tz: "UTC" }
  ];

  // Build full searchable timezone catalog
  const ALL_TIMEZONES = (() => {
    const map = new Map();
    CURATED_CITIES.forEach((c) => map.set(c.tz, c));
    if (typeof Intl.supportedValuesOf === "function") {
      try {
        for (const tz of Intl.supportedValuesOf("timeZone")) {
          if (!map.has(tz)) {
            const parts = tz.split("/");
            const city = parts[parts.length - 1].replace(/_/g, " ");
            const region = parts.length > 1 ? parts[0].replace(/_/g, " ") : "Time Zone";
            map.set(tz, { city, region, tz });
          }
        }
      } catch {
        // Fallback to curated list
      }
    }
    return Array.from(map.values());
  })();

  // Default initial state
  const defaultState = {
    theme: window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    use24Hour: false,
    cities: [
      { city: "New Delhi", region: "India", tz: "Asia/Kolkata" },
      { city: "London", region: "United Kingdom", tz: "Europe/London" },
      { city: "New York", region: "United States", tz: "America/New_York" },
      { city: "Tokyo", region: "Japan", tz: "Asia/Tokyo" },
      { city: "Sydney", region: "Australia", tz: "Australia/Sydney" }
    ],
    alarms: [
      {
        id: "alm-sample-1",
        time: "08:00",
        label: "Morning check-in",
        tz: LOCAL_TZ,
        days: [1, 2, 3, 4, 5],
        sound: "bell",
        snooze: 10,
        enabled: true,
        lastFiredKey: null,
        snoozeUntil: null
      }
    ]
  };

  let state = loadState();
  let scrubOffsetMinutes = 0;
  let activeRingingAlarm = null;
  let ringingInterval = null;
  let audioCtx = null;
  let activeTab = "clocks";

  // DOM References
  const el = {
    html: document.documentElement,
    fmt12: document.getElementById("fmt-12"),
    fmt24: document.getElementById("fmt-24"),
    themeToggle: document.getElementById("theme-toggle"),
    iconMoon: document.getElementById("icon-moon"),
    iconSun: document.getElementById("icon-sun"),

    heroTicks: document.getElementById("hero-ticks"),
    heroHour: document.getElementById("hero-hour"),
    heroMinute: document.getElementById("hero-minute"),
    heroSecond: document.getElementById("hero-second"),
    localTzLabel: document.getElementById("local-tz-label"),
    previewBadge: document.getElementById("preview-badge"),
    heroTime: document.getElementById("hero-time"),
    heroSeconds: document.getElementById("hero-seconds"),
    heroPeriod: document.getElementById("hero-period"),
    heroDate: document.getElementById("hero-date"),
    nextAlarmSummary: document.getElementById("next-alarm-summary"),
    nextAlarmText: document.getElementById("next-alarm-text"),

    tabClocks: document.getElementById("tab-clocks"),
    tabAlarms: document.getElementById("tab-alarms"),
    tabAlarmCount: document.getElementById("tab-alarm-count"),
    panelClocks: document.getElementById("panel-clocks"),
    panelAlarms: document.getElementById("panel-alarms"),

    scrubber: document.getElementById("time-scrubber"),
    scrubberOffsetText: document.getElementById("scrubber-offset-text"),
    btnResetScrub: document.getElementById("btn-reset-scrub"),

    cityGrid: document.getElementById("city-grid"),
    cityEmpty: document.getElementById("city-empty"),
    btnOpenAddCity: document.getElementById("btn-open-add-city"),

    alarmList: document.getElementById("alarm-list"),
    alarmEmpty: document.getElementById("alarm-empty"),
    btnOpenAddAlarm: document.getElementById("btn-open-add-alarm"),
    btnTestAlarm: document.getElementById("btn-test-alarm"),
    btnNotifPerm: document.getElementById("btn-notif-perm"),

    modalCity: document.getElementById("modal-city"),
    btnCloseCity: document.getElementById("btn-close-city"),
    citySearch: document.getElementById("city-search"),
    cityResults: document.getElementById("city-results"),

    modalAlarm: document.getElementById("modal-alarm"),
    modalAlarmTitle: document.getElementById("modal-alarm-title"),
    btnCloseAlarm: document.getElementById("btn-close-alarm"),
    btnCancelAlarm: document.getElementById("btn-cancel-alarm"),
    alarmForm: document.getElementById("alarm-form"),
    alarmId: document.getElementById("alarm-id"),
    alarmTime: document.getElementById("alarm-time"),
    alarmTimezone: document.getElementById("alarm-timezone"),
    alarmLabel: document.getElementById("alarm-label"),
    alarmDays: document.getElementById("alarm-days"),
    alarmSound: document.getElementById("alarm-sound"),
    alarmSnooze: document.getElementById("alarm-snooze"),
    btnPreviewSound: document.getElementById("btn-preview-sound"),

    modalRinging: document.getElementById("modal-ringing"),
    ringingTime: document.getElementById("ringing-time"),
    ringingLabel: document.getElementById("ringing-label"),
    ringingTz: document.getElementById("ringing-tz"),
    btnSnooze: document.getElementById("btn-snooze"),
    btnDismiss: document.getElementById("btn-dismiss")
  };

  /* ========================================================================
     Persistence & Preferences
     ======================================================================== */

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        theme: parsed.theme === "dark" ? "dark" : "light",
        use24Hour: Boolean(parsed.use24Hour),
        cities: Array.isArray(parsed.cities) ? parsed.cities : defaultState.cities,
        alarms: Array.isArray(parsed.alarms) ? parsed.alarms : defaultState.alarms
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function applyTheme() {
    el.html.setAttribute("data-theme", state.theme);
    const isDark = state.theme === "dark";
    el.iconMoon.toggleAttribute("hidden", isDark);
    el.iconSun.toggleAttribute("hidden", !isDark);
    el.themeToggle.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
  }

  function applyTimeFormatUI() {
    el.fmt12.setAttribute("aria-pressed", String(!state.use24Hour));
    el.fmt24.setAttribute("aria-pressed", String(state.use24Hour));
  }

  /* ========================================================================
     Date & Timezone Formatting Helpers
     ======================================================================== */

  const partsFormatterCache = new Map();
  const dateFormatterCache = new Map();

  function getPartsInTz(date, timeZone) {
    let formatter = partsFormatterCache.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        weekday: "short",
        hour12: false
      });
      partsFormatterCache.set(timeZone, formatter);
    }
    const parts = {};
    for (const p of formatter.formatToParts(date)) {
      if (p.type !== "literal") parts[p.type] = p.value;
    }
    const hour = parts.hour === "24" ? 0 : Number(parts.hour);
    const minute = Number(parts.minute);
    const second = Number(parts.second);
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      weekday: weekdayMap[parts.weekday] ?? 0,
      dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    };
  }

  function getTzOffsetMinutes(date, timeZone) {
    const parts = getPartsInTz(date, timeZone);
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const baseUtc = Math.floor(date.getTime() / 1000) * 1000;
    return Math.round((asUtc - baseUtc) / 60000);
  }

  function formatOffsetDiff(date, targetTz) {
    const diff = getTzOffsetMinutes(date, targetTz) - getTzOffsetMinutes(date, LOCAL_TZ);
    if (diff === 0) return "Same time";
    const sign = diff > 0 ? "+" : "−";
    const abs = Math.abs(diff);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m === 0 ? `${sign}${h}h` : `${sign}${h}h ${m}m`;
  }

  function formatUtcOffsetLabel(date, timeZone) {
    const offset = getTzOffsetMinutes(date, timeZone);
    if (offset === 0) return "UTC+0";
    const sign = offset > 0 ? "+" : "−";
    const abs = Math.abs(offset);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, "0")}`;
  }

  function getDayRelativeLabel(date, targetTz) {
    const localKey = getPartsInTz(date, LOCAL_TZ).dateKey;
    const targetKey = getPartsInTz(date, targetTz).dateKey;
    if (targetKey === localKey) return "Today";
    return targetKey > localKey ? "Tomorrow" : "Yesterday";
  }

  function formatClockDisplay(hour24, minute, use24) {
    if (use24) {
      return {
        time: `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
        period: ""
      };
    }
    const period = hour24 >= 12 ? "PM" : "AM";
    const h12 = hour24 % 12 || 12;
    return {
      time: `${String(h12).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
      period
    };
  }

  function getCityDisplayName(tz) {
    const match = ALL_TIMEZONES.find((c) => c.tz === tz);
    if (match) return match.city;
    return tz.split("/").pop().replace(/_/g, " ");
  }

  function formatDuration(ms) {
    const totalMinutes = Math.max(0, Math.ceil(ms / 60000));
    if (totalMinutes < 1) return "less than 1m";
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const mins = totalMinutes % 60;
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (mins > 0 && days === 0) parts.push(`${mins}m`);
    return parts.join(" ");
  }

  /* ========================================================================
     Analog Clock SVG Helpers
     ======================================================================== */

  function buildDialTicks(container, count = 60, rOuter = 82) {
    const ns = "http://www.w3.org/2000/svg";
    container.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const isMajor = i % 5 === 0;
      const angle = (i * 6 * Math.PI) / 180;
      const len = isMajor ? 10 : 5;
      const x1 = 100 + Math.sin(angle) * rOuter;
      const y1 = 100 - Math.cos(angle) * rOuter;
      const x2 = 100 + Math.sin(angle) * (rOuter - len);
      const y2 = 100 - Math.cos(angle) * (rOuter - len);
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", x1.toFixed(2));
      line.setAttribute("y1", y1.toFixed(2));
      line.setAttribute("x2", x2.toFixed(2));
      line.setAttribute("y2", y2.toFixed(2));
      if (isMajor) line.classList.add("major");
      container.appendChild(line);
    }
  }

  function setClockHands(hourEl, minEl, secEl, hour, minute, second, ms = 0) {
    const secDeg = (second + ms / 1000) * 6;
    const minDeg = (minute + second / 60) * 6;
    const hourDeg = ((hour % 12) + minute / 60) * 30;
    if (hourEl) hourEl.setAttribute("transform", `rotate(${hourDeg.toFixed(2)} 100 100)`);
    if (minEl) minEl.setAttribute("transform", `rotate(${minDeg.toFixed(2)} 100 100)`);
    if (secEl) secEl.setAttribute("transform", `rotate(${secDeg.toFixed(2)} 100 100)`);
  }

  function createMiniAnalogSvg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 200 200");
    svg.setAttribute("class", "analog-clock mini-analog");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `
      <circle class="dial-bezel" cx="100" cy="100" r="96"></circle>
      <circle class="dial-face" cx="100" cy="100" r="88"></circle>
      <g class="dial-ticks">
        <line class="major" x1="100" y1="22" x2="100" y2="34"></line>
        <line class="major" x1="178" y1="100" x2="166" y2="100"></line>
        <line class="major" x1="100" y1="178" x2="100" y2="166"></line>
        <line class="major" x1="22" y1="100" x2="34" y2="100"></line>
      </g>
      <line class="hand-hour" x1="100" y1="106" x2="100" y2="54"></line>
      <line class="hand-minute" x1="100" y1="110" x2="100" y2="34"></line>
      <circle class="dial-cap-outer" cx="100" cy="100" r="7"></circle>
    `;
    return svg;
  }

  /* ========================================================================
     Web Audio Synthesizer (Alarm Chimes)
     ======================================================================== */

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(ctx, freq, startOffset, duration, type = "sine", gainPeak = 0.14) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffset);
    osc.stop(ctx.currentTime + startOffset + duration + 0.02);
  }

  function playChimePattern(soundKey) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    switch (soundKey) {
      case "marimba":
        playTone(ctx, 523.25, 0.0, 0.25, "triangle", 0.22);
        playTone(ctx, 659.25, 0.16, 0.25, "triangle", 0.2);
        playTone(ctx, 783.99, 0.32, 0.32, "triangle", 0.2);
        playTone(ctx, 1046.5, 0.48, 0.45, "triangle", 0.16);
        break;
      case "digital":
        playTone(ctx, 980, 0.0, 0.11, "square", 0.07);
        playTone(ctx, 980, 0.16, 0.11, "square", 0.07);
        playTone(ctx, 980, 0.32, 0.11, "square", 0.07);
        playTone(ctx, 980, 0.48, 0.11, "square", 0.07);
        break;
      case "pulse":
        playTone(ctx, 440, 0.0, 0.4, "sine", 0.16);
        playTone(ctx, 660, 0.0, 0.4, "sine", 0.08);
        playTone(ctx, 554.37, 0.48, 0.45, "sine", 0.16);
        playTone(ctx, 830.61, 0.48, 0.45, "sine", 0.08);
        break;
      case "bell":
      default:
        playTone(ctx, 587.33, 0.0, 0.9, "sine", 0.16);
        playTone(ctx, 1174.66, 0.0, 0.45, "sine", 0.06);
        playTone(ctx, 880, 0.35, 0.95, "sine", 0.14);
        break;
    }
  }

  function startRingingSound(soundKey) {
    stopRingingSound();
    playChimePattern(soundKey);
    ringingInterval = setInterval(() => playChimePattern(soundKey), 1800);
  }

  function stopRingingSound() {
    if (ringingInterval) {
      clearInterval(ringingInterval);
      ringingInterval = null;
    }
  }

  /* ========================================================================
     Rendering World Clocks
     ======================================================================== */

  const cityCardRefs = new Map();

  function renderCityGrid() {
    el.cityGrid.innerHTML = "";
    cityCardRefs.clear();
    el.cityEmpty.hidden = state.cities.length > 0;

    state.cities.forEach((cityObj) => {
      const card = document.createElement("article");
      card.className = "city-card";
      card.setAttribute("data-tz", cityObj.tz);

      const top = document.createElement("div");
      top.className = "city-card-top";

      const info = document.createElement("div");
      info.className = "city-info";
      info.innerHTML = `
        <div class="city-name-row">
          <h3 class="city-name">${escapeHtml(cityObj.city)}</h3>
          <span class="day-indicator" title="Day / Night indicator"></span>
        </div>
        <p class="city-region">${escapeHtml(cityObj.region)}</p>
      `;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "icon-btn icon-btn-subtle icon-btn-danger";
      removeBtn.setAttribute("aria-label", `Remove ${cityObj.city}`);
      removeBtn.title = "Remove city";
      removeBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <path d="M18 6L6 18M6 6l12 12"></path>
        </svg>
      `;
      removeBtn.addEventListener("click", () => removeCity(cityObj.tz));

      top.append(info, removeBtn);

      const main = document.createElement("div");
      main.className = "city-card-main";

      const timeBlock = document.createElement("div");
      timeBlock.className = "city-time-block";
      timeBlock.innerHTML = `
        <div class="city-time-row">
          <span class="city-time tabular">--:--</span>
          <span class="city-period"></span>
        </div>
        <span class="city-date-offset">Today</span>
      `;

      const miniSvg = createMiniAnalogSvg();
      main.append(timeBlock, miniSvg);

      const daybarWrap = document.createElement("div");
      daybarWrap.className = "city-daybar-wrap";
      daybarWrap.innerHTML = `
        <div class="city-daybar" title="Work hours shaded (09:00–17:00)">
          <div class="city-daybar-work"></div>
          <div class="city-daybar-marker"></div>
        </div>
        <div class="city-daybar-meta">
          <span class="city-utc-label tabular">UTC</span>
          <span class="city-diff-label tabular">Same time</span>
        </div>
      `;

      card.append(top, main, daybarWrap);
      el.cityGrid.appendChild(card);

      cityCardRefs.set(cityObj.tz, {
        card,
        dayIcon: info.querySelector(".day-indicator"),
        time: timeBlock.querySelector(".city-time"),
        period: timeBlock.querySelector(".city-period"),
        dateOffset: timeBlock.querySelector(".city-date-offset"),
        hourHand: miniSvg.querySelector(".hand-hour"),
        minHand: miniSvg.querySelector(".hand-minute"),
        marker: daybarWrap.querySelector(".city-daybar-marker"),
        utcLabel: daybarWrap.querySelector(".city-utc-label"),
        diffLabel: daybarWrap.querySelector(".city-diff-label")
      });
    });

    updateAllClocks();
  }

  function removeCity(tz) {
    state.cities = state.cities.filter((c) => c.tz !== tz);
    saveState();
    renderCityGrid();
  }

  function addCity(cityObj) {
    if (state.cities.some((c) => c.tz === cityObj.tz)) return;
    state.cities.push(cityObj);
    saveState();
    renderCityGrid();
  }

  function getSunIconSvg() {
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>`;
  }

  function getMoonIconSvg() {
    return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
  }

  function updateAllClocks() {
    const now = new Date();
    const displayDate = new Date(now.getTime() + scrubOffsetMinutes * 60000);

    // Update hero local clock
    const localParts = getPartsInTz(displayDate, LOCAL_TZ);
    const heroFmt = formatClockDisplay(localParts.hour, localParts.minute, state.use24Hour);
    el.heroTime.textContent = heroFmt.time;
    el.heroSeconds.textContent = String(localParts.second).padStart(2, "0");
    el.heroPeriod.textContent = heroFmt.period;
    el.heroPeriod.hidden = state.use24Hour;

    const heroDateKey = `long:${LOCAL_TZ}`;
    if (!dateFormatterCache.has(heroDateKey)) {
      dateFormatterCache.set(
        heroDateKey,
        new Intl.DateTimeFormat("en-US", {
          timeZone: LOCAL_TZ,
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric"
        })
      );
    }
    el.heroDate.textContent = dateFormatterCache.get(heroDateKey).format(displayDate);

    el.localTzLabel.textContent = `${getCityDisplayName(LOCAL_TZ)} · ${formatUtcOffsetLabel(displayDate, LOCAL_TZ)}`;

    setClockHands(
      el.heroHour,
      el.heroMinute,
      el.heroSecond,
      localParts.hour,
      localParts.minute,
      localParts.second,
      scrubOffsetMinutes === 0 ? displayDate.getMilliseconds() : 0
    );

    // Scrubber preview UI
    const isScrubbed = scrubOffsetMinutes !== 0;
    el.previewBadge.hidden = !isScrubbed;
    el.btnResetScrub.hidden = !isScrubbed;
    el.scrubberOffsetText.classList.toggle("is-offset", isScrubbed);
    if (!isScrubbed) {
      el.scrubberOffsetText.textContent = "Live";
    } else {
      const sign = scrubOffsetMinutes > 0 ? "+" : "−";
      const abs = Math.abs(scrubOffsetMinutes);
      const h = Math.floor(abs / 60);
      const m = abs % 60;
      el.scrubberOffsetText.textContent = m === 0 ? `${sign}${h}h` : `${sign}${h}h ${m}m`;
    }

    // Update each world clock card
    for (const [tz, refs] of cityCardRefs.entries()) {
      const p = getPartsInTz(displayDate, tz);
      const fmt = formatClockDisplay(p.hour, p.minute, state.use24Hour);
      refs.time.textContent = fmt.time;
      refs.period.textContent = fmt.period;
      refs.period.hidden = state.use24Hour;

      const relDay = getDayRelativeLabel(displayDate, tz);
      const shortKey = `short:${tz}`;
      if (!dateFormatterCache.has(shortKey)) {
        dateFormatterCache.set(
          shortKey,
          new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            weekday: "short",
            month: "short",
            day: "numeric"
          })
        );
      }
      const shortDate = dateFormatterCache.get(shortKey).format(displayDate);
      refs.dateOffset.textContent = `${relDay} · ${shortDate}`;

      const isDay = p.hour >= 6 && p.hour < 18;
      refs.dayIcon.className = `day-indicator ${isDay ? "is-day" : "is-night"}`;
      refs.dayIcon.innerHTML = isDay ? getSunIconSvg() : getMoonIconSvg();
      refs.dayIcon.setAttribute("title", isDay ? "Daytime" : "Nighttime");

      setClockHands(refs.hourHand, refs.minHand, null, p.hour, p.minute, 0);

      const pct = ((p.hour * 60 + p.minute) / 1440) * 100;
      refs.marker.style.left = `${pct.toFixed(2)}%`;

      refs.utcLabel.textContent = formatUtcOffsetLabel(displayDate, tz);
      refs.diffLabel.textContent = formatOffsetDiff(displayDate, tz);
    }

    updateNextAlarmSummary(now);
  }

  /* ========================================================================
     Alarm Scheduling & Rendering
     ======================================================================== */

  function computeNextTriggerMs(alarm, nowDate = new Date()) {
    if (!alarm.enabled) return null;
    if (alarm.snoozeUntil && alarm.snoozeUntil > nowDate.getTime()) {
      return alarm.snoozeUntil;
    }

    const [hh, mm] = alarm.time.split(":").map(Number);
    const nowMs = nowDate.getTime();
    const tz = alarm.tz || LOCAL_TZ;
    const repeatDays = Array.isArray(alarm.days) ? alarm.days : [];

    // Scan up to 8 days forward (minute-exact in target timezone, DST-safe)
    const nowParts = getPartsInTz(nowDate, tz);
    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      // Construct an approximate UTC moment for (year, month, day + dayOffset, hh, mm)
      const approxUtc = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day + dayOffset, hh, mm, 0);
      const offsetMin = getTzOffsetMinutes(new Date(approxUtc), tz);
      let candidateMs = approxUtc - offsetMin * 60000;

      // Refine once in case of DST boundary transition
      const refinedOffset = getTzOffsetMinutes(new Date(candidateMs), tz);
      candidateMs = approxUtc - refinedOffset * 60000;

      if (candidateMs <= nowMs) continue;
      if (repeatDays.length === 0) return candidateMs;

      const candParts = getPartsInTz(new Date(candidateMs), tz);
      if (repeatDays.includes(candParts.weekday)) {
        return candidateMs;
      }
    }
    return null;
  }

  function formatRepeatSummary(days) {
    if (!days || days.length === 0) return "Once";
    if (days.length === 7) return "Every day";
    const sorted = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    if (sorted.length === 5 && sorted.every((d) => d >= 1 && d <= 5)) return "Weekdays";
    if (sorted.length === 2 && sorted.includes(0) && sorted.includes(6)) return "Weekends";
    return sorted.map((d) => DAY_SHORT[d]).join(", ");
  }

  function renderAlarms() {
    el.alarmList.innerHTML = "";
    const sorted = [...state.alarms].sort((a, b) => a.time.localeCompare(b.time));
    el.alarmEmpty.hidden = sorted.length > 0;
    const activeCount = sorted.filter((a) => a.enabled).length;
    el.tabAlarmCount.textContent = String(activeCount);

    const now = new Date();

    sorted.forEach((alarm) => {
      const [hh, mm] = alarm.time.split(":").map(Number);
      const fmt = formatClockDisplay(hh, mm, state.use24Hour);
      const nextMs = computeNextTriggerMs(alarm, now);
      const tzLabel = alarm.tz === LOCAL_TZ ? "Local" : getCityDisplayName(alarm.tz);
      const countdownStr = nextMs
        ? (alarm.snoozeUntil && alarm.snoozeUntil > now.getTime()
            ? `Snoozed · ${formatDuration(nextMs - now.getTime())}`
            : `in ${formatDuration(nextMs - now.getTime())}`)
        : "Paused";

      const card = document.createElement("article");
      card.className = `alarm-card${alarm.enabled ? "" : " is-disabled"}`;
      card.dataset.id = alarm.id;

      card.innerHTML = `
        <div class="alarm-info">
          <div class="alarm-time-row">
            <span class="alarm-time tabular">${fmt.time}</span>
            ${state.use24Hour ? "" : `<span class="alarm-period">${fmt.period}</span>`}
          </div>
          <div class="alarm-label">${escapeHtml(alarm.label || "Alarm")}</div>
          <div class="alarm-meta">
            <span>${escapeHtml(formatRepeatSummary(alarm.days))}</span>
            <span>·</span>
            <span>${escapeHtml(tzLabel)}</span>
            <span>·</span>
            <span class="alarm-countdown">${escapeHtml(countdownStr)}</span>
          </div>
        </div>
        <div class="alarm-controls">
          <label class="switch" title="${alarm.enabled ? "Disable alarm" : "Enable alarm"}">
            <input type="checkbox" ${alarm.enabled ? "checked" : ""} aria-label="Toggle ${escapeHtml(alarm.label || alarm.time)} alarm" />
            <span class="switch-track"></span>
          </label>
          <div class="alarm-action-btns">
            <button type="button" class="icon-btn icon-btn-subtle btn-edit-alarm" aria-label="Edit alarm" title="Edit">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
            </button>
            <button type="button" class="icon-btn icon-btn-subtle icon-btn-danger btn-delete-alarm" aria-label="Delete alarm" title="Delete">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                <path d="M10 11v6M14 11v6"></path>
              </svg>
            </button>
          </div>
        </div>
      `;

      const toggle = card.querySelector('input[type="checkbox"]');
      toggle.addEventListener("change", () => {
        ensureAudioCtx();
        alarm.enabled = toggle.checked;
        if (!alarm.enabled) alarm.snoozeUntil = null;
        saveState();
        renderAlarms();
        updateNextAlarmSummary(new Date());
      });

      card.querySelector(".btn-edit-alarm").addEventListener("click", () => openAlarmModal(alarm));
      card.querySelector(".btn-delete-alarm").addEventListener("click", () => {
        state.alarms = state.alarms.filter((a) => a.id !== alarm.id);
        saveState();
        renderAlarms();
        updateNextAlarmSummary(new Date());
      });

      el.alarmList.appendChild(card);
    });
  }

  function updateNextAlarmSummary(now) {
    let soonest = null;
    let soonestMs = Infinity;
    for (const alarm of state.alarms) {
      const next = computeNextTriggerMs(alarm, now);
      if (next && next < soonestMs) {
        soonestMs = next;
        soonest = alarm;
      }
    }
    if (!soonest) {
      el.nextAlarmSummary.classList.remove("has-alarm");
      el.nextAlarmText.textContent = "No active alarms";
      return;
    }
    const [hh, mm] = soonest.time.split(":").map(Number);
    const fmt = formatClockDisplay(hh, mm, state.use24Hour);
    const label = soonest.label ? ` · ${soonest.label}` : "";
    el.nextAlarmSummary.classList.add("has-alarm");
    el.nextAlarmText.textContent = `Next alarm: ${fmt.time}${fmt.period ? " " + fmt.period : ""}${label} (in ${formatDuration(soonestMs - now.getTime())})`;
  }

  function checkAlarms() {
    if (activeRingingAlarm) return;
    const now = new Date();
    const nowMs = now.getTime();

    for (const alarm of state.alarms) {
      if (!alarm.enabled) continue;

      // Check snooze expiry
      if (alarm.snoozeUntil && nowMs >= alarm.snoozeUntil) {
        alarm.snoozeUntil = null;
        saveState();
        triggerAlarm(alarm);
        return;
      }

      const tz = alarm.tz || LOCAL_TZ;
      const p = getPartsInTz(now, tz);
      const [hh, mm] = alarm.time.split(":").map(Number);
      const fireKey = `${p.dateKey}-${alarm.time}`;

      if (p.hour === hh && p.minute === mm && p.second < 10 && alarm.lastFiredKey !== fireKey) {
        const repeatDays = Array.isArray(alarm.days) ? alarm.days : [];
        if (repeatDays.length === 0 || repeatDays.includes(p.weekday)) {
          alarm.lastFiredKey = fireKey;
          if (repeatDays.length === 0) {
            alarm.enabled = false;
          }
          saveState();
          renderAlarms();
          triggerAlarm(alarm);
          return;
        }
      }
    }
  }

  function triggerAlarm(alarm, isTest = false) {
    activeRingingAlarm = { alarm, isTest };
    const [hh, mm] = alarm.time.split(":").map(Number);
    const fmt = formatClockDisplay(hh, mm, state.use24Hour);
    el.ringingTime.textContent = `${fmt.time}${fmt.period ? " " + fmt.period : ""}`;
    el.ringingLabel.textContent = isTest ? `${alarm.label || "Alarm"} (Test)` : (alarm.label || "Alarm");
    el.ringingTz.textContent = `${getCityDisplayName(alarm.tz || LOCAL_TZ)} · ${formatUtcOffsetLabel(new Date(), alarm.tz || LOCAL_TZ)}`;
    el.btnSnooze.textContent = `Snooze ${alarm.snooze || 10}m`;
    el.modalRinging.hidden = false;

    startRingingSound(alarm.sound || "bell");

    if (!isTest && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(alarm.label || "World Clock Alarm", {
          body: `It's ${fmt.time}${fmt.period ? " " + fmt.period : ""} in ${getCityDisplayName(alarm.tz || LOCAL_TZ)}`
        });
      } catch {
        // Ignore notification errors
      }
    }
  }

  function dismissRingingAlarm() {
    stopRingingSound();
    el.modalRinging.hidden = true;
    activeRingingAlarm = null;
    renderAlarms();
    updateNextAlarmSummary(new Date());
  }

  function snoozeRingingAlarm() {
    if (!activeRingingAlarm) return;
    const { alarm, isTest } = activeRingingAlarm;
    if (!isTest) {
      const mins = Number(alarm.snooze) || 10;
      alarm.enabled = true;
      alarm.snoozeUntil = Date.now() + mins * 60000;
      saveState();
    }
    dismissRingingAlarm();
  }

  /* ========================================================================
     Modals: Add City & Add/Edit Alarm
     ======================================================================== */

  function openCityModal() {
    el.citySearch.value = "";
    renderCityResults("");
    el.modalCity.hidden = false;
    setTimeout(() => el.citySearch.focus(), 40);
  }

  function closeCityModal() {
    el.modalCity.hidden = true;
  }

  function renderCityResults(query) {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const pinnedSet = new Set(state.cities.map((c) => c.tz));

    const filtered = ALL_TIMEZONES.filter((item) => {
      if (!q) return CURATED_CITIES.some((c) => c.tz === item.tz);
      return (
        item.city.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.tz.toLowerCase().includes(q) ||
        formatUtcOffsetLabel(now, item.tz).toLowerCase().includes(q)
      );
    }).slice(0, 32);

    el.cityResults.innerHTML = "";
    if (filtered.length === 0) {
      el.cityResults.innerHTML = `<p class="field-hint" style="padding:12px 4px;">No matching cities found.</p>`;
      return;
    }

    filtered.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "city-result-item";
      const isAdded = pinnedSet.has(item.tz);
      btn.disabled = isAdded;
      const p = getPartsInTz(now, item.tz);
      const fmt = formatClockDisplay(p.hour, p.minute, state.use24Hour);
      btn.innerHTML = `
        <div>
          <div class="city-result-name">${escapeHtml(item.city)}</div>
          <div class="city-result-sub">${escapeHtml(item.region)} · ${escapeHtml(formatUtcOffsetLabel(now, item.tz))}${isAdded ? " · Added" : ""}</div>
        </div>
        <span class="city-result-time tabular">${fmt.time}${fmt.period ? " " + fmt.period : ""}</span>
      `;
      btn.addEventListener("click", () => {
        addCity(item);
        closeCityModal();
      });
      el.cityResults.appendChild(btn);
    });
  }

  function populateAlarmTimezoneSelect(selectedTz) {
    el.alarmTimezone.innerHTML = "";
    const options = [{ city: `Local (${getCityDisplayName(LOCAL_TZ)})`, tz: LOCAL_TZ }];
    state.cities.forEach((c) => {
      if (c.tz !== LOCAL_TZ) {
        options.push({ city: `${c.city} (${formatUtcOffsetLabel(new Date(), c.tz)})`, tz: c.tz });
      }
    });
    if (selectedTz && !options.some((o) => o.tz === selectedTz)) {
      options.push({ city: `${getCityDisplayName(selectedTz)} (${formatUtcOffsetLabel(new Date(), selectedTz)})`, tz: selectedTz });
    }
    options.forEach((opt) => {
      const o = document.createElement("option");
      o.value = opt.tz;
      o.textContent = opt.city;
      if (opt.tz === (selectedTz || LOCAL_TZ)) o.selected = true;
      el.alarmTimezone.appendChild(o);
    });
  }

  function openAlarmModal(alarm = null) {
    ensureAudioCtx();
    const isEdit = Boolean(alarm);
    el.modalAlarmTitle.textContent = isEdit ? "Edit Alarm" : "New Alarm";
    el.alarmId.value = isEdit ? alarm.id : "";

    if (isEdit) {
      el.alarmTime.value = alarm.time;
      el.alarmLabel.value = alarm.label || "";
      el.alarmSound.value = alarm.sound || "bell";
      el.alarmSnooze.value = String(alarm.snooze || 10);
      populateAlarmTimezoneSelect(alarm.tz || LOCAL_TZ);
      setSelectedDays(alarm.days || []);
    } else {
      const soon = new Date(Date.now() + 30 * 60000);
      const p = getPartsInTz(soon, LOCAL_TZ);
      el.alarmTime.value = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
      el.alarmLabel.value = "";
      el.alarmSound.value = "bell";
      el.alarmSnooze.value = "10";
      populateAlarmTimezoneSelect(LOCAL_TZ);
      setSelectedDays([]);
    }

    el.modalAlarm.hidden = false;
    setTimeout(() => el.alarmTime.focus(), 40);
  }

  function closeAlarmModal() {
    el.modalAlarm.hidden = true;
  }

  function setSelectedDays(days) {
    const set = new Set(days.map(Number));
    el.alarmDays.querySelectorAll(".day-chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", String(set.has(Number(chip.dataset.day))));
    });
  }

  function getSelectedDays() {
    return Array.from(el.alarmDays.querySelectorAll('.day-chip[aria-pressed="true"]')).map((chip) => Number(chip.dataset.day));
  }

  /* ========================================================================
     Utilities & Events
     ======================================================================== */

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function setActiveMobileTab(tab) {
    activeTab = tab;
    el.tabClocks.classList.toggle("active", tab === "clocks");
    el.tabAlarms.classList.toggle("active", tab === "alarms");
    el.tabClocks.setAttribute("aria-selected", String(tab === "clocks"));
    el.tabAlarms.setAttribute("aria-selected", String(tab === "alarms"));
    el.panelClocks.classList.toggle("is-hidden-mobile", tab !== "clocks");
    el.panelAlarms.classList.toggle("is-hidden-mobile", tab !== "alarms");
  }

  function updateNotificationButton() {
    if (!("Notification" in window) || Notification.permission !== "default") {
      el.btnNotifPerm.hidden = true;
      return;
    }
    el.btnNotifPerm.hidden = false;
  }

  function bindEvents() {
    // 12h / 24h format toggle
    el.fmt12.addEventListener("click", () => {
      state.use24Hour = false;
      saveState();
      applyTimeFormatUI();
      updateAllClocks();
      renderAlarms();
    });

    el.fmt24.addEventListener("click", () => {
      state.use24Hour = true;
      saveState();
      applyTimeFormatUI();
      updateAllClocks();
      renderAlarms();
    });

    // Theme toggle
    el.themeToggle.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveState();
      applyTheme();
    });

    // Mobile tabs
    el.tabClocks.addEventListener("click", () => setActiveMobileTab("clocks"));
    el.tabAlarms.addEventListener("click", () => setActiveMobileTab("alarms"));

    // Scrubber
    el.scrubber.addEventListener("input", () => {
      scrubOffsetMinutes = Number(el.scrubber.value);
      updateAllClocks();
    });

    el.btnResetScrub.addEventListener("click", () => {
      scrubOffsetMinutes = 0;
      el.scrubber.value = "0";
      updateAllClocks();
    });

    // Add City Modal
    el.btnOpenAddCity.addEventListener("click", openCityModal);
    el.btnCloseCity.addEventListener("click", closeCityModal);
    el.citySearch.addEventListener("input", () => renderCityResults(el.citySearch.value));
    el.modalCity.addEventListener("click", (e) => {
      if (e.target === el.modalCity) closeCityModal();
    });

    // Add/Edit Alarm Modal
    el.btnOpenAddAlarm.addEventListener("click", () => openAlarmModal());
    el.btnCloseAlarm.addEventListener("click", closeAlarmModal);
    el.btnCancelAlarm.addEventListener("click", closeAlarmModal);
    el.modalAlarm.addEventListener("click", (e) => {
      if (e.target === el.modalAlarm) closeAlarmModal();
    });

    el.alarmDays.querySelectorAll(".day-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const current = chip.getAttribute("aria-pressed") === "true";
        chip.setAttribute("aria-pressed", String(!current));
      });
    });

    el.btnPreviewSound.addEventListener("click", () => {
      playChimePattern(el.alarmSound.value);
    });

    el.alarmForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const id = el.alarmId.value || `alm-${Date.now()}`;
      const alarmObj = {
        id,
        time: el.alarmTime.value,
        label: el.alarmLabel.value.trim(),
        tz: el.alarmTimezone.value || LOCAL_TZ,
        days: getSelectedDays(),
        sound: el.alarmSound.value || "bell",
        snooze: Number(el.alarmSnooze.value) || 10,
        enabled: true,
        lastFiredKey: null,
        snoozeUntil: null
      };

      const existingIdx = state.alarms.findIndex((a) => a.id === id);
      if (existingIdx >= 0) {
        state.alarms[existingIdx] = alarmObj;
      } else {
        state.alarms.push(alarmObj);
      }

      saveState();
      closeAlarmModal();
      renderAlarms();
      updateNextAlarmSummary(new Date());
    });

    // Test Alarm button
    el.btnTestAlarm.addEventListener("click", () => {
      const nowParts = getPartsInTz(new Date(), LOCAL_TZ);
      triggerAlarm(
        {
          id: "test",
          time: `${String(nowParts.hour).padStart(2, "0")}:${String(nowParts.minute).padStart(2, "0")}`,
          label: "Preview Chime",
          tz: LOCAL_TZ,
          sound: "bell",
          snooze: 5
        },
        true
      );
    });

    // Ringing actions
    el.btnDismiss.addEventListener("click", dismissRingingAlarm);
    el.btnSnooze.addEventListener("click", snoozeRingingAlarm);

    // Notifications permission button
    el.btnNotifPerm.addEventListener("click", async () => {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore
      }
      updateNotificationButton();
    });

    // Escape closes modals
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!el.modalCity.hidden) closeCityModal();
        if (!el.modalAlarm.hidden) closeAlarmModal();
      }
    });
  }

  /* ========================================================================
     Initialization & Clock Loop
     ======================================================================== */

  function init() {
    applyTheme();
    applyTimeFormatUI();
    buildDialTicks(el.heroTicks, 60, 82);
    setActiveMobileTab(activeTab);
    renderCityGrid();
    renderAlarms();
    updateNotificationButton();
    bindEvents();

    // Update smoothly every 250ms (keeps analog second hand responsive and checks alarms cleanly)
    setInterval(() => {
      updateAllClocks();
      checkAlarms();
    }, 250);

    // Refresh countdown strings inside alarm cards every 30s
    setInterval(() => {
      renderAlarms();
    }, 30000);
  }

  init();
})();
