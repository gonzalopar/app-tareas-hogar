// Generado con npm run funcion desde fuente.ts. No editar a mano.

// supabase/functions/avisos/fuente.ts
import * as webpush from "jsr:@negrel/webpush@0.5.0";

// node_modules/date-fns-tz/dist/esm/_lib/tzTokenizeDate/index.js
function tzTokenizeDate(date, timeZone) {
  const dtf = getDateTimeFormat(timeZone);
  return "formatToParts" in dtf ? partsOffset(dtf, date) : hackyOffset(dtf, date);
}
var typeToPos = {
  year: 0,
  month: 1,
  day: 2,
  hour: 3,
  minute: 4,
  second: 5
};
function partsOffset(dtf, date) {
  try {
    const formatted = dtf.formatToParts(date);
    const filled = [];
    for (let i = 0; i < formatted.length; i++) {
      const pos = typeToPos[formatted[i].type];
      if (pos !== void 0) {
        filled[pos] = parseInt(formatted[i].value, 10);
      }
    }
    return filled;
  } catch (error) {
    if (error instanceof RangeError) {
      return [NaN];
    }
    throw error;
  }
}
function hackyOffset(dtf, date) {
  const formatted = dtf.format(date);
  const parsed = /(\d+)\/(\d+)\/(\d+),? (\d+):(\d+):(\d+)/.exec(formatted);
  return [
    parseInt(parsed[3], 10),
    parseInt(parsed[1], 10),
    parseInt(parsed[2], 10),
    parseInt(parsed[4], 10),
    parseInt(parsed[5], 10),
    parseInt(parsed[6], 10)
  ];
}
var dtfCache = {};
var testDateFormatted = new Intl.DateTimeFormat("en-US", {
  hourCycle: "h23",
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
}).format(/* @__PURE__ */ new Date("2014-06-25T04:00:00.123Z"));
var hourCycleSupported = testDateFormatted === "06/25/2014, 00:00:00" || testDateFormatted === "\u200E06\u200E/\u200E25\u200E/\u200E2014\u200E \u200E00\u200E:\u200E00\u200E:\u200E00";
function getDateTimeFormat(timeZone) {
  if (!dtfCache[timeZone]) {
    dtfCache[timeZone] = hourCycleSupported ? new Intl.DateTimeFormat("en-US", {
      hourCycle: "h23",
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }) : new Intl.DateTimeFormat("en-US", {
      hour12: false,
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }
  return dtfCache[timeZone];
}

// node_modules/date-fns-tz/dist/esm/_lib/newDateUTC/index.js
function newDateUTC(fullYear, month, day, hour, minute, second, millisecond) {
  const utcDate = /* @__PURE__ */ new Date(0);
  utcDate.setUTCFullYear(fullYear, month, day);
  utcDate.setUTCHours(hour, minute, second, millisecond);
  return utcDate;
}

// node_modules/date-fns-tz/dist/esm/_lib/tzParseTimezone/index.js
var MILLISECONDS_IN_HOUR = 36e5;
var MILLISECONDS_IN_MINUTE = 6e4;
var patterns = {
  timezone: /([Z+-].*)$/,
  timezoneZ: /^(Z)$/,
  timezoneHH: /^([+-]\d{2})$/,
  timezoneHHMM: /^([+-])(\d{2}):?(\d{2})$/
};
function tzParseTimezone(timezoneString, date, isUtcDate) {
  if (!timezoneString) {
    return 0;
  }
  let token = patterns.timezoneZ.exec(timezoneString);
  if (token) {
    return 0;
  }
  let hours;
  let absoluteOffset;
  token = patterns.timezoneHH.exec(timezoneString);
  if (token) {
    hours = parseInt(token[1], 10);
    if (!validateTimezone(hours)) {
      return NaN;
    }
    return -(hours * MILLISECONDS_IN_HOUR);
  }
  token = patterns.timezoneHHMM.exec(timezoneString);
  if (token) {
    hours = parseInt(token[2], 10);
    const minutes = parseInt(token[3], 10);
    if (!validateTimezone(hours, minutes)) {
      return NaN;
    }
    absoluteOffset = Math.abs(hours) * MILLISECONDS_IN_HOUR + minutes * MILLISECONDS_IN_MINUTE;
    return token[1] === "+" ? -absoluteOffset : absoluteOffset;
  }
  if (isValidTimezoneIANAString(timezoneString)) {
    date = new Date(date || Date.now());
    const utcDate = isUtcDate ? date : toUtcDate(date);
    const offset = calcOffset(utcDate, timezoneString);
    const fixedOffset = isUtcDate ? offset : fixOffset(date, offset, timezoneString);
    return -fixedOffset;
  }
  return NaN;
}
function toUtcDate(date) {
  return newDateUTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
}
function calcOffset(date, timezoneString) {
  const tokens = tzTokenizeDate(date, timezoneString);
  const asUTC = newDateUTC(tokens[0], tokens[1] - 1, tokens[2], tokens[3] % 24, tokens[4], tokens[5], 0).getTime();
  let asTS = date.getTime();
  const over = asTS % 1e3;
  asTS -= over >= 0 ? over : 1e3 + over;
  return asUTC - asTS;
}
function fixOffset(date, offset, timezoneString) {
  const localTS = date.getTime();
  let utcGuess = localTS - offset;
  const o2 = calcOffset(new Date(utcGuess), timezoneString);
  if (offset === o2) {
    return offset;
  }
  utcGuess -= o2 - offset;
  const o3 = calcOffset(new Date(utcGuess), timezoneString);
  if (o2 === o3) {
    return o2;
  }
  return Math.max(o2, o3);
}
function validateTimezone(hours, minutes) {
  return -23 <= hours && hours <= 23 && (minutes == null || 0 <= minutes && minutes <= 59);
}
var validIANATimezoneCache = {};
function isValidTimezoneIANAString(timeZoneString) {
  if (validIANATimezoneCache[timeZoneString])
    return true;
  try {
    new Intl.DateTimeFormat(void 0, { timeZone: timeZoneString });
    validIANATimezoneCache[timeZoneString] = true;
    return true;
  } catch (error) {
    return false;
  }
}

// node_modules/date-fns-tz/dist/esm/format/formatters/index.js
var MILLISECONDS_IN_MINUTE2 = 60 * 1e3;

// node_modules/date-fns-tz/dist/esm/_lib/getTimezoneOffsetInMilliseconds/index.js
function getTimezoneOffsetInMilliseconds(date) {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()));
  utcDate.setUTCFullYear(date.getFullYear());
  return +date - +utcDate;
}

// node_modules/date-fns-tz/dist/esm/_lib/tzPattern/index.js
var tzPattern = /(Z|[+-]\d{2}(?::?\d{2})?| UTC| [a-zA-Z]+\/[a-zA-Z_]+(?:\/[a-zA-Z_]+)?)$/;

// node_modules/date-fns-tz/dist/esm/toDate/index.js
var MILLISECONDS_IN_HOUR2 = 36e5;
var MILLISECONDS_IN_MINUTE3 = 6e4;
var DEFAULT_ADDITIONAL_DIGITS = 2;
var patterns2 = {
  dateTimePattern: /^([0-9W+-]+)(T| )(.*)/,
  datePattern: /^([0-9W+-]+)(.*)/,
  plainTime: /:/,
  // year tokens
  YY: /^(\d{2})$/,
  YYY: [
    /^([+-]\d{2})$/,
    // 0 additional digits
    /^([+-]\d{3})$/,
    // 1 additional digit
    /^([+-]\d{4})$/
    // 2 additional digits
  ],
  YYYY: /^(\d{4})/,
  YYYYY: [
    /^([+-]\d{4})/,
    // 0 additional digits
    /^([+-]\d{5})/,
    // 1 additional digit
    /^([+-]\d{6})/
    // 2 additional digits
  ],
  // date tokens
  MM: /^-(\d{2})$/,
  DDD: /^-?(\d{3})$/,
  MMDD: /^-?(\d{2})-?(\d{2})$/,
  Www: /^-?W(\d{2})$/,
  WwwD: /^-?W(\d{2})-?(\d{1})$/,
  HH: /^(\d{2}([.,]\d*)?)$/,
  HHMM: /^(\d{2}):?(\d{2}([.,]\d*)?)$/,
  HHMMSS: /^(\d{2}):?(\d{2}):?(\d{2}([.,]\d*)?)$/,
  // time zone tokens (to identify the presence of a tz)
  timeZone: tzPattern
};
function toDate(argument, options = {}) {
  if (arguments.length < 1) {
    throw new TypeError("1 argument required, but only " + arguments.length + " present");
  }
  if (argument === null) {
    return /* @__PURE__ */ new Date(NaN);
  }
  const additionalDigits = options.additionalDigits == null ? DEFAULT_ADDITIONAL_DIGITS : Number(options.additionalDigits);
  if (additionalDigits !== 2 && additionalDigits !== 1 && additionalDigits !== 0) {
    throw new RangeError("additionalDigits must be 0, 1 or 2");
  }
  if (argument instanceof Date || typeof argument === "object" && Object.prototype.toString.call(argument) === "[object Date]") {
    return new Date(argument.getTime());
  } else if (typeof argument === "number" || Object.prototype.toString.call(argument) === "[object Number]") {
    return new Date(argument);
  } else if (!(Object.prototype.toString.call(argument) === "[object String]")) {
    return /* @__PURE__ */ new Date(NaN);
  }
  const dateStrings = splitDateString(argument);
  const { year, restDateString } = parseYear(dateStrings.date, additionalDigits);
  const date = parseDate(restDateString, year);
  if (date === null || isNaN(date.getTime())) {
    return /* @__PURE__ */ new Date(NaN);
  }
  if (date) {
    const timestamp = date.getTime();
    let time = 0;
    let offset;
    if (dateStrings.time) {
      time = parseTime(dateStrings.time);
      if (time === null || isNaN(time)) {
        return /* @__PURE__ */ new Date(NaN);
      }
    }
    if (dateStrings.timeZone || options.timeZone) {
      offset = tzParseTimezone(dateStrings.timeZone || options.timeZone, new Date(timestamp + time));
      if (isNaN(offset)) {
        return /* @__PURE__ */ new Date(NaN);
      }
    } else {
      offset = getTimezoneOffsetInMilliseconds(new Date(timestamp + time));
      offset = getTimezoneOffsetInMilliseconds(new Date(timestamp + time + offset));
    }
    return new Date(timestamp + time + offset);
  } else {
    return /* @__PURE__ */ new Date(NaN);
  }
}
function splitDateString(dateString) {
  const dateStrings = {};
  let parts = patterns2.dateTimePattern.exec(dateString);
  let timeString;
  if (!parts) {
    parts = patterns2.datePattern.exec(dateString);
    if (parts) {
      dateStrings.date = parts[1];
      timeString = parts[2];
    } else {
      dateStrings.date = null;
      timeString = dateString;
    }
  } else {
    dateStrings.date = parts[1];
    timeString = parts[3];
  }
  if (timeString) {
    const token = patterns2.timeZone.exec(timeString);
    if (token) {
      dateStrings.time = timeString.replace(token[1], "");
      dateStrings.timeZone = token[1].trim();
    } else {
      dateStrings.time = timeString;
    }
  }
  return dateStrings;
}
function parseYear(dateString, additionalDigits) {
  if (dateString) {
    const patternYYY = patterns2.YYY[additionalDigits];
    const patternYYYYY = patterns2.YYYYY[additionalDigits];
    let token = patterns2.YYYY.exec(dateString) || patternYYYYY.exec(dateString);
    if (token) {
      const yearString = token[1];
      return {
        year: parseInt(yearString, 10),
        restDateString: dateString.slice(yearString.length)
      };
    }
    token = patterns2.YY.exec(dateString) || patternYYY.exec(dateString);
    if (token) {
      const centuryString = token[1];
      return {
        year: parseInt(centuryString, 10) * 100,
        restDateString: dateString.slice(centuryString.length)
      };
    }
  }
  return {
    year: null
  };
}
function parseDate(dateString, year) {
  if (year === null) {
    return null;
  }
  let date;
  let month;
  let week;
  if (!dateString || !dateString.length) {
    date = /* @__PURE__ */ new Date(0);
    date.setUTCFullYear(year);
    return date;
  }
  let token = patterns2.MM.exec(dateString);
  if (token) {
    date = /* @__PURE__ */ new Date(0);
    month = parseInt(token[1], 10) - 1;
    if (!validateDate(year, month)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    date.setUTCFullYear(year, month);
    return date;
  }
  token = patterns2.DDD.exec(dateString);
  if (token) {
    date = /* @__PURE__ */ new Date(0);
    const dayOfYear = parseInt(token[1], 10);
    if (!validateDayOfYearDate(year, dayOfYear)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    date.setUTCFullYear(year, 0, dayOfYear);
    return date;
  }
  token = patterns2.MMDD.exec(dateString);
  if (token) {
    date = /* @__PURE__ */ new Date(0);
    month = parseInt(token[1], 10) - 1;
    const day = parseInt(token[2], 10);
    if (!validateDate(year, month, day)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    date.setUTCFullYear(year, month, day);
    return date;
  }
  token = patterns2.Www.exec(dateString);
  if (token) {
    week = parseInt(token[1], 10) - 1;
    if (!validateWeekDate(week)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    return dayOfISOWeekYear(year, week);
  }
  token = patterns2.WwwD.exec(dateString);
  if (token) {
    week = parseInt(token[1], 10) - 1;
    const dayOfWeek = parseInt(token[2], 10) - 1;
    if (!validateWeekDate(week, dayOfWeek)) {
      return /* @__PURE__ */ new Date(NaN);
    }
    return dayOfISOWeekYear(year, week, dayOfWeek);
  }
  return null;
}
function parseTime(timeString) {
  let hours;
  let minutes;
  let token = patterns2.HH.exec(timeString);
  if (token) {
    hours = parseFloat(token[1].replace(",", "."));
    if (!validateTime(hours)) {
      return NaN;
    }
    return hours % 24 * MILLISECONDS_IN_HOUR2;
  }
  token = patterns2.HHMM.exec(timeString);
  if (token) {
    hours = parseInt(token[1], 10);
    minutes = parseFloat(token[2].replace(",", "."));
    if (!validateTime(hours, minutes)) {
      return NaN;
    }
    return hours % 24 * MILLISECONDS_IN_HOUR2 + minutes * MILLISECONDS_IN_MINUTE3;
  }
  token = patterns2.HHMMSS.exec(timeString);
  if (token) {
    hours = parseInt(token[1], 10);
    minutes = parseInt(token[2], 10);
    const seconds = parseFloat(token[3].replace(",", "."));
    if (!validateTime(hours, minutes, seconds)) {
      return NaN;
    }
    return hours % 24 * MILLISECONDS_IN_HOUR2 + minutes * MILLISECONDS_IN_MINUTE3 + seconds * 1e3;
  }
  return null;
}
function dayOfISOWeekYear(isoWeekYear, week, day) {
  week = week || 0;
  day = day || 0;
  const date = /* @__PURE__ */ new Date(0);
  date.setUTCFullYear(isoWeekYear, 0, 4);
  const fourthOfJanuaryDay = date.getUTCDay() || 7;
  const diff = week * 7 + day + 1 - fourthOfJanuaryDay;
  date.setUTCDate(date.getUTCDate() + diff);
  return date;
}
var DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
var DAYS_IN_MONTH_LEAP_YEAR = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function isLeapYearIndex(year) {
  return year % 400 === 0 || year % 4 === 0 && year % 100 !== 0;
}
function validateDate(year, month, date) {
  if (month < 0 || month > 11) {
    return false;
  }
  if (date != null) {
    if (date < 1) {
      return false;
    }
    const isLeapYear = isLeapYearIndex(year);
    if (isLeapYear && date > DAYS_IN_MONTH_LEAP_YEAR[month]) {
      return false;
    }
    if (!isLeapYear && date > DAYS_IN_MONTH[month]) {
      return false;
    }
  }
  return true;
}
function validateDayOfYearDate(year, dayOfYear) {
  if (dayOfYear < 1) {
    return false;
  }
  const isLeapYear = isLeapYearIndex(year);
  if (isLeapYear && dayOfYear > 366) {
    return false;
  }
  if (!isLeapYear && dayOfYear > 365) {
    return false;
  }
  return true;
}
function validateWeekDate(week, day) {
  if (week < 0 || week > 52) {
    return false;
  }
  if (day != null && (day < 0 || day > 6)) {
    return false;
  }
  return true;
}
function validateTime(hours, minutes, seconds) {
  if (hours < 0 || hours >= 25) {
    return false;
  }
  if (minutes != null && (minutes < 0 || minutes >= 60)) {
    return false;
  }
  if (seconds != null && (seconds < 0 || seconds >= 60)) {
    return false;
  }
  return true;
}

// node_modules/date-fns-tz/dist/esm/toZonedTime/index.js
function toZonedTime(date, timeZone, options) {
  date = toDate(date, options);
  const offsetMilliseconds = tzParseTimezone(timeZone, date, true);
  const d = new Date(date.getTime() - offsetMilliseconds);
  const resultDate = /* @__PURE__ */ new Date(0);
  resultDate.setFullYear(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  resultDate.setHours(d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds());
  return resultDate;
}

// node_modules/date-fns-tz/dist/esm/fromZonedTime/index.js
function fromZonedTime(date, timeZone, options) {
  if (typeof date === "string" && !date.match(tzPattern)) {
    return toDate(date, { ...options, timeZone });
  }
  date = toDate(date, options);
  const utc = newDateUTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()).getTime();
  const offsetMilliseconds = tzParseTimezone(timeZone, new Date(utc));
  return new Date(utc + offsetMilliseconds);
}

// src/lib/semana.ts
var ZONA = "America/Santiago";
var DIA_CIERRE = 0;
var HORA_CIERRE = 22;
function cierreLocal(y, m, d) {
  const pared2 = new Date(Date.UTC(y, m, d, HORA_CIERRE, 0, 0));
  const iso = pared2.toISOString().slice(0, 19);
  return fromZonedTime(iso, ZONA);
}
function semanaDe(instante) {
  const z = toZonedTime(instante, ZONA);
  const dow = z.getDay();
  let atras = (dow - DIA_CIERRE + 7) % 7;
  if (atras === 0 && z.getHours() < HORA_CIERRE) atras = 7;
  const y = z.getFullYear();
  const m = z.getMonth();
  const d = z.getDate() - atras;
  return { inicio: cierreLocal(y, m, d), fin: cierreLocal(y, m, d + 7) };
}
function semanaAnterior(s) {
  return semanaDe(new Date(s.inicio.getTime() - 1));
}

// src/lib/periodos.ts
var ANCLA_QUINCENA = semanaDe(/* @__PURE__ */ new Date("2026-01-07T12:00:00Z")).inicio;
var SEMANA_MS = 7 * 864e5;
var SIN_FIN = /* @__PURE__ */ new Date("9999-12-31T00:00:00Z");
var pad = (n) => String(n).padStart(2, "0");
function pared(y, m, d, h = 0) {
  const iso = new Date(Date.UTC(y, m, d, h)).toISOString().slice(0, 19);
  return fromZonedTime(iso, ZONA);
}
function periodoDe(p, instante) {
  if (p === "a_pedido") return { clave: "p", inicio: /* @__PURE__ */ new Date(0), fin: SIN_FIN };
  if (p === "quincenal") {
    let s = semanaDe(instante);
    const n = Math.round((s.inicio.getTime() - ANCLA_QUINCENA.getTime()) / SEMANA_MS);
    if ((n % 2 + 2) % 2 === 1) s = semanaAnterior(s);
    return { clave: "q:" + s.inicio.toISOString(), inicio: s.inicio, fin: semanaDe(s.fin).fin };
  }
  if (p === "semanal") {
    const s = semanaDe(instante);
    return { clave: "s:" + s.inicio.toISOString(), inicio: s.inicio, fin: s.fin };
  }
  const z = toZonedTime(instante, ZONA);
  const y = z.getFullYear(), m = z.getMonth(), d = z.getDate();
  if (p === "diario") {
    return { clave: `d:${y}-${pad(m + 1)}-${pad(d)}`, inicio: pared(y, m, d), fin: pared(y, m, d + 1) };
  }
  return { clave: `m:${y}-${pad(m + 1)}`, inicio: pared(y, m, 1), fin: pared(y, m + 1, 1) };
}
function periodosQueVencen(p, desde, hasta) {
  const out = [];
  if (p === "a_pedido") return out;
  let per = periodoDe(p, desde);
  while (per.fin.getTime() <= hasta.getTime()) {
    if (per.fin.getTime() > desde.getTime()) out.push(per);
    per = periodoDe(p, per.fin);
  }
  return out;
}

// src/lib/puntaje.ts
function movimientosAjustes(ajustes, ahora) {
  const out = [];
  for (const a of ajustes) {
    const cuenta = a.tipo === "resta" ? a.estado === "aplicada" : a.estado === "aprobada";
    const cuando = a.tipo === "resta" ? a.creado_en : a.resuelto_en;
    if (!cuenta || !cuando) continue;
    const instante = new Date(cuando);
    if (instante.getTime() > ahora.getTime()) continue;
    out.push({ perfil_id: a.perfil_id, tarea_id: 0, puntos: a.tipo === "resta" ? -a.puntos : a.puntos, instante, tipo: "ajuste", periodo: `a:${a.id}`, motivo: a.motivo });
  }
  return out;
}
function movimientos(tareas, selecciones, completadas, ahora, ajustes = []) {
  const porId = new Map(tareas.map((t) => [t.id, t]));
  const hechas = new Set(completadas.map((c) => `${c.tarea_id}|${c.periodo}`));
  const out = completadas.map((c) => ({
    perfil_id: c.perfil_id,
    tarea_id: c.tarea_id,
    puntos: c.puntos,
    instante: new Date(c.completada_en),
    tipo: "completada",
    periodo: c.periodo
  }));
  for (const s of selecciones) {
    const t = porId.get(s.tarea_id);
    if (!t || t.periodicidad === "diario" || t.compartida) continue;
    const desde = new Date(s.desde);
    const hasta = s.hasta ? new Date(Math.min(new Date(s.hasta).getTime(), ahora.getTime())) : ahora;
    for (const per of periodosQueVencen(t.periodicidad, desde, hasta)) {
      if (hechas.has(`${t.id}|${per.clave}`)) continue;
      out.push({
        perfil_id: s.perfil_id,
        tarea_id: t.id,
        puntos: 0,
        // no cumplir no resta
        instante: new Date(per.fin.getTime() - 1),
        tipo: "no_cumplida",
        periodo: per.clave
      });
    }
  }
  return out.concat(movimientosAjustes(ajustes, ahora));
}
function totalesSemana(movs, semana) {
  const tot = /* @__PURE__ */ new Map();
  for (const m of movs) {
    const t = m.instante.getTime();
    if (t >= semana.inicio.getTime() && t < semana.fin.getTime()) {
      tot.set(m.perfil_id, (tot.get(m.perfil_id) ?? 0) + m.puntos);
    }
  }
  return tot;
}

// src/lib/tienda.ts
function entregaDe(c, recompensas, perfilIds) {
  const r = recompensas.find((x) => x.id === c.recompensa_id);
  return r?.ofrece_id ?? perfilIds.find((id) => id !== c.perfil_id);
}

// src/lib/pololeo.ts
var NOMBRE_CATEGORIA = {
  comida: "Comida",
  salida: "Salida",
  panorama: "Panorama",
  viaje: "Viaje",
  regalo: "Regalo",
  detalle: "Detalle"
};
var EMOJI_CATEGORIA = {
  comida: "\u{1F37D}\uFE0F",
  salida: "\u{1F3AD}",
  panorama: "\u{1F304}",
  viaje: "\u{1F9F3}",
  regalo: "\u{1F381}",
  detalle: "\u{1F48C}"
};
var EN_CURSO = ["sugerido", "planificado", "confirmado"];
var DIA_MS = 864e5;
var pad2 = (n) => String(n).padStart(2, "0");
function diaLocal(instante) {
  const z = toZonedTime(instante, ZONA);
  return `${z.getFullYear()}-${pad2(z.getMonth() + 1)}-${pad2(z.getDate())}`;
}
function horaLocal(instante) {
  const z = toZonedTime(instante, ZONA);
  return { hora: z.getHours(), diaSemana: z.getDay() };
}
var diasEntre = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DIA_MS);
var esBisiesto = (y) => y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
function proximaOcurrencia(f, hoy) {
  if (!f.anual) {
    const dias = diasEntre(hoy, f.fecha);
    return dias < 0 ? null : { dia: f.fecha, dias, anos: null };
  }
  const [y0, m, d] = f.fecha.split("-").map(Number);
  const y = Number(hoy.slice(0, 4));
  const en = (a\u00F1o) => `${a\u00F1o}-${pad2(m)}-${pad2(m === 2 && d === 29 && !esBisiesto(a\u00F1o) ? 28 : d)}`;
  let dia = en(y);
  if (diasEntre(hoy, dia) < 0) dia = en(y + 1);
  const anos = Number(dia.slice(0, 4)) - y0;
  return { dia, dias: diasEntre(hoy, dia), anos: anos > 0 ? anos : null };
}
function avisosDeFechas(fechas, ahora, horaAviso) {
  if (horaLocal(ahora).hora < horaAviso) return [];
  const hoy = diaLocal(ahora);
  const r = [];
  for (const f of fechas) {
    const o = proximaOcurrencia(f, hoy);
    if (o && f.avisos.includes(o.dias)) r.push({ clave: `pf|${f.id}|${o.dia}|${o.dias}`, fecha: f, ocurrencia: o });
  }
  return r;
}
function textoAvisoFecha({ fecha, ocurrencia: o }) {
  const cuando = o.dias === 0 ? "Hoy" : o.dias === 1 ? "Ma\xF1ana" : `En ${o.dias} d\xEDas`;
  const anos = o.anos ? ` (${o.anos} ${o.anos === 1 ? "a\xF1o" : "a\xF1os"})` : "";
  const consejo = o.dias >= 7 ? "Buen momento para reservar o comprar algo." : o.dias > 0 ? "\xBFYa tienes todo listo?" : "\xA1Que sea un gran d\xEDa!";
  return { titulo: `\u{1F49B} ${cuando}: ${fecha.nombre}${anos}`, cuerpo: consejo };
}
var instantePlan = (p) => Date.parse(p.realizado_en ?? p.inicio ?? p.creado_en);
function elegirPanorama(panoramas, planes, ahora, azar = Math.random) {
  const activos = panoramas.filter((p) => !p.archivado);
  const enCurso = new Set(planes.filter((p) => EN_CURSO.includes(p.estado)).map((p) => p.panorama_id));
  const rechazados = new Set(planes.filter((p) => p.estado === "descartado" && ahora.getTime() - Date.parse(p.creado_en) < 21 * DIA_MS).map((p) => p.panorama_id));
  let candidatos = activos.filter((p) => !enCurso.has(p.id) && !rechazados.has(p.id));
  if (candidatos.length === 0) candidatos = activos.filter((p) => !enCurso.has(p.id));
  if (candidatos.length === 0) return null;
  const hechos = planes.filter((p) => p.estado === "realizado" || p.estado === "confirmado" || p.estado === "planificado");
  const ultimo = [...hechos].sort((a, b) => instantePlan(b) - instantePlan(a))[0];
  const pesos = candidatos.map((c) => {
    const suyos = planes.filter((p) => p.panorama_id === c.id && p.estado === "realizado").sort((a, b) => instantePlan(b) - instantePlan(a));
    const dias = suyos.length ? Math.max(0, (ahora.getTime() - instantePlan(suyos[0])) / DIA_MS) : 365;
    let w = Math.min(dias, 365) + 30;
    if (ultimo && ultimo.categoria === c.categoria) w *= 0.3;
    if (suyos[0]?.repetir === false) w *= 0.15;
    const notas = suyos.map((s) => s.nota).filter((n) => n !== null);
    if (notas.length && notas.reduce((a, b) => a + b, 0) / notas.length >= 4) w *= 1.3;
    return w;
  });
  const total = pesos.reduce((a, b) => a + b, 0);
  let x = azar() * total;
  for (let i = 0; i < candidatos.length; i++) {
    x -= pesos[i];
    if (x < 0) return candidatos[i];
  }
  return candidatos[candidatos.length - 1];
}
var DIAS_ANTES_DE_SUGERIR_GUSTO = 7;
function elegirGusto(gustos, planes, ahora) {
  const enCurso = new Set(planes.filter((p) => EN_CURSO.includes(p.estado)).map((p) => p.gusto_id));
  const rechazados = new Set(planes.filter((p) => p.estado === "descartado" && ahora.getTime() - Date.parse(p.creado_en) < 21 * DIA_MS).map((p) => p.gusto_id));
  return gustos.filter((g) => g.tipo === "quiere" && !g.listo_en && !enCurso.has(g.id) && !rechazados.has(g.id) && ahora.getTime() - Date.parse(g.creado_en) >= DIAS_ANTES_DE_SUGERIR_GUSTO * DIA_MS).sort((a, b) => a.creado_en.localeCompare(b.creado_en))[0] ?? null;
}
function elegirSugerencia(panoramas, gustos, planes, ahora, azar = Math.random) {
  const sugeridos = planes.filter((p) => p.estado === "sugerido" || p.estado === "descartado" || p.automatica).sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const gusto = elegirGusto(gustos, planes, ahora);
  const panorama = elegirPanorama(panoramas, planes, ahora, azar);
  if (gusto && (sugeridos[0]?.gusto_id == null || !panorama)) return { tipo: "gusto", gusto };
  if (panorama) return { tipo: "panorama", panorama };
  return null;
}
function planDeSugerencia(s) {
  return s.tipo === "gusto" ? { gusto_id: s.gusto.id, panorama_id: null, titulo: s.gusto.texto, categoria: s.gusto.categoria } : { gusto_id: null, panorama_id: s.panorama.id, titulo: s.panorama.titulo, categoria: s.panorama.categoria };
}
function textoSugerencia(s, ahora) {
  if (s.tipo === "gusto") {
    const dias = Math.floor((ahora.getTime() - Date.parse(s.gusto.creado_en)) / DIA_MS);
    const hace = dias >= 14 ? `hace ${Math.floor(dias / 7)} semanas` : `hace ${dias} d\xEDas`;
    return { titulo: "\u{1F49B} \xBFTe acuerdas de esto?", cuerpo: `${hace} anotaste que quer\xEDa: ${s.gusto.texto}. \xC1brelo en Pololeo para planificarlo.` };
  }
  const p = s.panorama;
  return { titulo: `\u{1F49B} \xBFQu\xE9 tal esta idea? ${EMOJI_CATEGORIA[p.categoria]}`, cuerpo: `${p.titulo} (${NOMBRE_CATEGORIA[p.categoria]}). \xC1brela en Pololeo para planificarla.` };
}
function tocaSugerencia(a, planes, ahora) {
  if (!a.sugerencias) return false;
  const { hora, diaSemana } = horaLocal(ahora);
  if (diaSemana !== a.dia_semana || hora < a.hora) return false;
  const ultima = Math.max(0, ...planes.filter((p) => p.automatica).map((p) => Date.parse(p.creado_en)));
  return ahora.getTime() - ultima >= (a.cada_semanas * 7 - 1) * DIA_MS;
}

// supabase/functions/avisos/fuente.ts
var URL_BASE = Deno.env.get("SUPABASE_URL");
var CLAVE = (() => {
  const s = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (s) {
    const o = JSON.parse(s);
    return o.default ?? Object.values(o)[0];
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
})();
var H = { apikey: CLAVE, Authorization: `Bearer ${CLAVE}`, "Content-Type": "application/json" };
async function leer(tabla, query = "select=*") {
  const r = await fetch(`${URL_BASE}/rest/v1/${tabla}?${query}`, { headers: H });
  if (!r.ok) throw new Error(`${tabla}: ${r.status} ${await r.text()}`);
  return await r.json();
}
async function marcar(clave) {
  const r = await fetch(`${URL_BASE}/rest/v1/avisos_enviados`, { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ clave }) });
  if (r.status === 409) return false;
  if (!r.ok) throw new Error(`avisos_enviados: ${r.status} ${await r.text()}`);
  return true;
}
async function borrarSuscripcion(endpoint) {
  await fetch(`${URL_BASE}/rest/v1/suscripciones?endpoint=eq.${encodeURIComponent(endpoint)}`, { method: "DELETE", headers: H });
}
var HORAS_ANTES = { diario: 4, semanal: 4, quincenal: 4, mensual: 14, a_pedido: 0 };
var fmtHora = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", hour: "2-digit", minute: "2-digit" });
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
var responder = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
var servidorPush = async () => webpush.ApplicationServer.new({
  contactInformation: "mailto:avisos@example.invalid",
  vapidKeys: await webpush.importVapidKeys(JSON.parse(Deno.env.get("VAPID_KEYS")))
});
async function empujar(app, suscripciones, perfilId, datos, ttl) {
  const ok = [];
  for (const s of suscripciones.filter((x) => perfilId === null || x.perfil_id === perfilId)) {
    try {
      const sub = app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } });
      await sub.pushTextMessage(JSON.stringify(datos), { ttl, urgency: webpush.Urgency.High });
      ok.push(s.perfil_id);
    } catch (e) {
      if (e instanceof webpush.PushMessageError && (e.isGone() || e.response.status === 404)) await borrarSuscripcion(s.endpoint);
      else console.error("push", e);
    }
  }
  return ok;
}
async function enlaceFoto(ruta) {
  const r = await fetch(
    `${URL_BASE}/storage/v1/object/sign/fotos/${ruta.split("/").map(encodeURIComponent).join("/")}`,
    { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 3600 }) }
  );
  if (!r.ok) {
    console.error("foto", r.status, await r.text());
    return void 0;
  }
  const { signedURL } = await r.json();
  return signedURL ? `${URL_BASE}/storage/v1${signedURL}` : void 0;
}
async function avisarMensaje(req) {
  let id;
  try {
    id = Number((await req.json()).mensaje);
  } catch {
    return responder({ error: "cuerpo inv\xE1lido" }, 400);
  }
  if (!Number.isInteger(id) || id <= 0) return responder({ error: "mensaje inv\xE1lido" }, 400);
  const [m] = await leer("mensajes", `select=*&id=eq.${id}`);
  if (!m) return responder({ error: "no existe" }, 404);
  if (Date.now() - new Date(m.creado_en).getTime() > 10 * 6e4) return responder({ ok: true, antiguo: true });
  if (!await marcar(`m|${m.id}`)) return responder({ ok: true, repetido: true });
  const [perfiles, suscripciones] = await Promise.all([
    leer("perfiles"),
    leer("suscripciones", `select=*&perfil_id=eq.${m.para_id}`)
  ]);
  const de = perfiles.find((p) => p.id === m.de_id)?.nombre ?? "Mensaje nuevo";
  const t = m.texto.trim();
  const texto = m.foto ? t ? `\u{1F4F7} ${t}` : "\u{1F4F7} Foto" : t;
  const imagen = m.foto ? await enlaceFoto(m.foto) : void 0;
  const enviados = await empujar(
    await servidorPush(),
    suscripciones,
    m.para_id,
    { titulo: de, cuerpo: texto.length > 300 ? texto.slice(0, 299) + "\u2026" : texto, imagen, etiqueta: `mensaje-${m.de_id}`, tipo: "mensaje", abrir: "mensajes" },
    24 * 3600
  );
  console.log(`mensaje ${m.id}: ${suscripciones.length} tel\xE9fono(s) de ${m.para_id}, ${enviados.length} enviado(s)`);
  return responder({ ok: true, telefonos: suscripciones.length, enviados: enviados.length });
}
async function borrarFotosVencidas() {
  const limite = new Date(Date.now() - 36e5).toISOString();
  const viejas = await leer("mensajes", `select=id,foto&foto=not.is.null&creado_en=lt.${limite}&limit=200`);
  if (viejas.length === 0) return;
  const r = await fetch(`${URL_BASE}/storage/v1/object/fotos`, { method: "DELETE", headers: H, body: JSON.stringify({ prefixes: viejas.map((v) => v.foto) }) });
  if (!r.ok) {
    console.error("borrar fotos", r.status, await r.text());
    return;
  }
  const u = await fetch(
    `${URL_BASE}/rest/v1/mensajes?id=in.(${viejas.map((v) => v.id).join(",")})`,
    { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ foto: null, foto_vencida: true }) }
  );
  if (!u.ok) console.error("mensajes", u.status, await u.text());
  else console.log(`fotos borradas: ${viejas.length}`);
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) {
    if (req.method === "POST") return await avisarMensaje(req);
    return new Response("no autorizado", { status: 401 });
  }
  await borrarFotosVencidas();
  const app = await servidorPush();
  const ahora = Deno.env.get("AHORA_PRUEBA") ? new Date(Deno.env.get("AHORA_PRUEBA")) : /* @__PURE__ */ new Date();
  const desde = new Date(ahora.getTime() - 45 * 864e5).toISOString();
  const [perfiles, tareas, selecciones, completadas, suscripciones] = await Promise.all([
    leer("perfiles"),
    leer("tareas"),
    leer("selecciones"),
    leer("completadas", `select=*&completada_en=gte.${desde}`),
    leer("suscripciones")
  ]);
  const nombre = (id) => perfiles.find((p) => p.id === id)?.nombre ?? "?";
  const enviados = [];
  async function enviar(perfilId, titulo, cuerpo, etiqueta, abrir) {
    for (const id of await empujar(app, suscripciones, perfilId, { titulo, cuerpo, etiqueta, abrir }, 6 * 3600)) enviados.push(`${etiqueta} \u2192 ${nombre(id)}`);
  }
  const hechas = new Set(completadas.map((c) => `${c.tarea_id}|${c.periodo}`));
  for (const p of perfiles) {
    const porVencer = [];
    for (const s of selecciones.filter((x) => x.perfil_id === p.id && x.hasta === null)) {
      const t = tareas.find((x) => x.id === s.tarea_id && x.activa);
      if (!t || t.periodicidad === "a_pedido") continue;
      const per = periodoDe(t.periodicidad, ahora);
      const aviso = per.fin.getTime() - HORAS_ANTES[t.periodicidad] * 36e5;
      if (ahora.getTime() < aviso || hechas.has(`${t.id}|${per.clave}`)) continue;
      porVencer.push({ t, fin: per.fin, clave: `r|${p.id}|${t.id}|${per.clave}` });
    }
    const nuevas = [];
    for (const x of porVencer) if (await marcar(x.clave)) nuevas.push(x);
    if (nuevas.length === 0) continue;
    const titulo = nuevas.length === 1 ? `\u23F0 ${nuevas[0].t.nombre} vence pronto` : `\u23F0 ${nuevas.length} tareas vencen pronto`;
    const cuerpo = nuevas.map((x) => `${x.t.nombre} (+${x.t.puntos}) hasta las ${fmtHora.format(new Date(x.fin.getTime() - 6e4))}`).join("\n");
    await enviar(p.id, titulo, cuerpo, `recordatorio-${p.id}`);
  }
  const cerrada = semanaAnterior(semanaDe(ahora));
  if (ahora.getTime() - cerrada.fin.getTime() < 6 * 36e5 && await marcar(`s|${cerrada.inicio.toISOString()}`)) {
    const movs = movimientos(tareas, selecciones, completadas, ahora);
    const tot = totalesSemana(movs, cerrada);
    const [a, b] = perfiles;
    const va = tot.get(a.id) ?? 0, vb = tot.get(b.id) ?? 0;
    const titulo = va === vb ? `\u{1F91D} Empate ${va}\u2013${vb}` : `\u{1F3C6} Gan\xF3 ${va > vb ? a.nombre : b.nombre}: ${Math.max(va, vb)}\u2013${Math.min(va, vb)}`;
    const pendientes = perfiles.map((p) => {
      const nc = movs.filter((m) => m.tipo === "no_cumplida" && m.perfil_id === p.id && m.instante >= cerrada.inicio && m.instante < cerrada.fin);
      const cuenta = /* @__PURE__ */ new Map();
      for (const m of nc) {
        const n = tareas.find((t) => t.id === m.tarea_id)?.nombre ?? "?";
        cuenta.set(n, (cuenta.get(n) ?? 0) + 1);
      }
      const lista = [...cuenta].map(([n, c]) => c > 1 ? `${n} \xD7${c}` : n).join(", ");
      return `${p.nombre}: ${lista || "nada pendiente"}`;
    });
    await enviar(null, titulo, "Qued\xF3 pendiente \u2192\n" + pendientes.join("\n"), "resumen");
  }
  try {
    await avisosCanjes(ahora, perfiles, enviar);
  } catch (e) {
    console.error("canjes", e);
  }
  try {
    await pololeo(ahora, enviar);
  } catch (e) {
    console.error("pololeo", e);
  }
  return new Response(JSON.stringify({ ok: true, enviados }), { headers: { "Content-Type": "application/json" } });
});
async function avisosCanjes(ahora, perfiles, enviar) {
  const desde = new Date(ahora.getTime() - 2 * 864e5).toISOString();
  let canjes, recompensas;
  try {
    [canjes, recompensas] = await Promise.all([
      leer("canjes", `select=*&or=(creado_en.gte.${desde},resuelto_en.gte.${desde})`),
      leer("recompensas", "select=*")
    ]);
  } catch {
    return;
  }
  const ids = perfiles.map((p) => p.id);
  const nombre = (id) => perfiles.find((p) => p.id === id)?.nombre ?? "?";
  for (const c of canjes) {
    const r = recompensas.find((x) => x.id === c.recompensa_id);
    const premio = `${r?.emoji ? r.emoji + " " : ""}${r?.nombre ?? "Premio"}`;
    if (c.estado === "pendiente" && await marcar(`c|${c.id}|pendiente`)) {
      await enviar(entregaDe(c, recompensas, ids) ?? null, `\u{1F381} ${nombre(c.perfil_id)} canje\xF3 un premio`, `${premio} (${c.puntos} pts). M\xE1rcalo entregado cuando lo cumplas.`, `canje-${c.id}`, "premios");
    }
    if ((c.estado === "entregado" || c.estado === "rechazado") && c.resuelto_en && await marcar(`c|${c.id}|${c.estado}`)) {
      const quien = nombre(entregaDe(c, recompensas, ids));
      const titulo = c.estado === "entregado" ? `\u2705 ${quien} entreg\xF3 tu premio` : `\u21A9\uFE0F ${quien} rechaz\xF3 tu canje`;
      const cuerpo = c.estado === "entregado" ? premio : `${premio}. Te devolvimos ${c.puntos} pts.${c.motivo ? `
\u201C${c.motivo}\u201D` : ""}`;
      await enviar(c.perfil_id, titulo, cuerpo, `canje-${c.id}`, "premios");
    }
  }
}
async function pololeo(ahora, enviar) {
  let ajustes;
  try {
    ajustes = await leer("pololeo_ajustes", "select=*&id=eq.1");
  } catch {
    return;
  }
  const a = ajustes[0];
  if (!a?.perfil_id) return;
  const [panoramas, planes, fechas, gustos] = await Promise.all([
    leer("pololeo_panoramas"),
    leer("pololeo_planes"),
    leer("pololeo_fechas"),
    leer("pololeo_gustos").catch(() => [])
    // migración 012 pendiente
  ]);
  for (const x of avisosDeFechas(fechas, ahora, a.hora_fechas)) {
    if (!await marcar(x.clave)) continue;
    const { titulo: titulo2, cuerpo: cuerpo2 } = textoAvisoFecha(x);
    await enviar(a.perfil_id, titulo2, cuerpo2, `pololeo-fecha-${x.fecha.id}`, "pololeo");
  }
  if (!tocaSugerencia(a, planes, ahora)) return;
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(ahora);
  if (!await marcar(`ps|${dia}`)) return;
  const pendientes = planes.filter((p) => p.estado === "sugerido");
  if (pendientes.length) {
    const r2 = await fetch(
      `${URL_BASE}/rest/v1/pololeo_planes?id=in.(${pendientes.map((p) => p.id).join(",")})`,
      { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ estado: "descartado" }) }
    );
    if (!r2.ok) console.error("pololeo_planes", r2.status, await r2.text());
  }
  const elegida = elegirSugerencia(panoramas, gustos, planes.map((p) => p.estado === "sugerido" ? { ...p, estado: "descartado" } : p), ahora);
  if (!elegida) return;
  const fila = planDeSugerencia(elegida);
  const r = await fetch(`${URL_BASE}/rest/v1/pololeo_planes`, {
    method: "POST",
    headers: { ...H, Prefer: "return=minimal" },
    body: JSON.stringify({ ...fila, gusto_id: fila.gusto_id ?? void 0, estado: "sugerido", automatica: true })
  });
  if (!r.ok) throw new Error(`pololeo_planes: ${r.status} ${await r.text()}`);
  const { titulo, cuerpo } = textoSugerencia(elegida, ahora);
  await enviar(a.perfil_id, titulo, cuerpo, "pololeo-sugerencia", "pololeo");
}
