// Sample values for the preview, formatted the way the watch formats them (see source/FieldFormatter.mc).
// The walk is the one in Walker's screenshots: 3.09 km in 23:31.

const KM = 1000;
const MILE = 1609.344;
const FOOT = 0.3048;

// Raw sample readings, in SI units
const SAMPLE = {
  CLOCK: { clock: [14, 11] },
  TIMER: { ms: 1411000 },
  ELAPSED: { ms: 1532000 },
  MOVING_TIME: { ms: 1298000 },
  STOPPED_TIME: { ms: 113000 },
  LAP_TIME: { ms: 402000 },
  LAST_LAP_TIME: { ms: 498000 },
  LAP_COUNT: { text: "3" },
  DISTANCE: { metres: 3090 },
  LAP_DISTANCE: { metres: 880 },
  LAST_LAP_DISTANCE: { metres: 1100 },
  PACE: { pace: 2.1896 },
  AVG_PACE: { pace: 1.8123 },
  MOVING_AVG_PACE: { pace: 2.3806 },
  LAP_PACE: { pace: 2.189 },
  LAST_LAP_PACE: { pace: 2.209 },
  BEST_PACE: { pace: 2.61 },
  SPEED: { speed: 2.1896 },
  AVG_SPEED: { speed: 1.8123 },
  MOVING_AVG_SPEED: { speed: 2.3806 },
  MAX_SPEED: { speed: 2.61 },
  LAP_SPEED: { speed: 2.189 },
  DISTANCE_TODAY: { metres: 6120 },
  STEPS: { text: "2331" },
  LAP_STEPS: { text: "812" },
  STEPS_TODAY: { text: "7490" },
  STEPS_TO_GOAL: { text: "2510" },
  STEP_GOAL_PERCENT: { text: "75" },
  CADENCE: { text: "112" },
  AVG_CADENCE: { text: "108" },
  MAX_CADENCE: { text: "121" },
  STEP_LENGTH: { stride: 0.73 },
  AVG_STEP_LENGTH: { stride: 0.7 },
  STEPS_PER_DISTANCE: { perDistance: 2331 / 3090 },
  FLOORS_UP: { text: "14" },
  FLOORS_DOWN: { text: "9" },
  HEART_RATE: { text: "106" },
  HR_ZONE: { text: "3" },
  HR_PERCENT_MAX: { text: "58" },
  HR_PERCENT_RESERVE: { text: "41" },
  AVG_HR: { text: "101" },
  MAX_HR: { text: "124" },
  LAP_AVG_HR: { text: "109" },
  TIME_IN_ZONE: { ms: 725000 },
  CALORIES: { text: "135" },
  CALORIES_TODAY: { text: "1742" },
  CALORIES_PER_HOUR: { text: "336" },
  TRAINING_EFFECT: { text: "2.3" },
  BODY_BATTERY: { text: "64" },
  STRESS: { text: "22" },
  RESPIRATION: { text: "18" },
  PULSE_OX: { text: "97" },
  INTENSITY_TODAY: { text: "34" },
  INTENSITY_WEEK: { text: "152" },
  ELEVATION: { elevation: 412 },
  ASCENT: { elevation: 286 },
  DESCENT: { elevation: 97 },
  LAP_ASCENT: { elevation: 74 },
  LAP_DESCENT: { elevation: 12 },
  MAX_ELEVATION: { elevation: 438 },
  MIN_ELEVATION: { elevation: 151 },
  VERTICAL_SPEED: { vertical: 0.118, signed: true },
  ASCENT_RATE: { vertical: 0.112 },
  GRADE: { text: "+8" },
  BATTERY: { text: "75" },
  GPS: { text: "Good" },
  // Phase 2, on Kinder Scout heading for Kinder Low, with a 12 km target in 4 hours
  SUN_NEXT: { clock: [16, 2] },
  DAYLIGHT_LEFT: { ms: 6660000 },
  DISTANCE_LEFT: { metres: 8910 },
  TIME_LEFT: { ms: 3743000 },
  ETA_TARGET: { clock: [15, 13] },
  REQUIRED_PACE: { pace: 0.7189 },
  TIME_ABOVE_ZONE: { ms: 410000 },
  HEIGHT_TO_SUMMIT: { elevation: 221 },
  ASCENT_LEFT: { elevation: 214 },
  TIME_TO_SUMMIT: { ms: 1973000 },
  NAISMITH_LEFT: { ms: 3311000 },
  DIST_TO_DEST: { metres: 4120 },
  DIST_TO_NEXT: { metres: 380 },
  ETA_DEST: { clock: [14, 40] },
  TIME_TO_DEST: { ms: 1731000 },
  HEIGHT_TO_DEST: { elevation: 221, signed: true },
  OFF_COURSE: { metres: 12 },
  HEADING: { text: "NE 46" },
  DIST_FROM_START: { metres: 2970 },
  DIR_TO_START: { text: "ESE 113" },
  WAYPOINT: { metres: 1540 },
  OS_GRID: { text: "SK 0833 8716", short: "SK 083 871" },
  IRISH_GRID: { text: "--" },
  UTM: { text: "30U 574756 5915269" },
  MGRS: { text: "30U WE 7475 1526", short: "30U WE 747 152" },
  LAT_LON: { text: "53.38123 -1.87612", short: "53.381 -1.876" },
  GPS_ACCURACY: { text: "Good" },
  TEMPERATURE: { text: "12°" },
  PRESSURE: { pressure: 101320 },
  PRESSURE_TREND: { pressureChange: -160 },
  WEATHER_TEMP: { text: "9°" },
  WEATHER: { text: "Cloudy" },
  WIND: { wind: 5.2, from: "SW" },
  RAIN_CHANCE: { text: "30" },
  BATTERY_DAYS: { text: "6.5" },
  BATTERY_GPS: { text: "75" },
  BATTERY_GPS_SMALL: { text: "75" },
  PHONE: { text: "On" },
  NOTIFICATIONS: { text: "2" },
  RAIN_AHEAD: { text: "2h 70%" },
  SOLAR: { text: "64" },
  WORKOUT_STEP: { text: "Brisk 2/5" },
  STEP_LEFT: { ms: 106000 },
};

function duration(ms, short) {
  const total = Math.floor(ms / 1000);
  let minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const two = (n) => String(n).padStart(2, "0");
  if (minutes < 60) return `${minutes}:${two(seconds)}`;
  const hours = Math.floor(minutes / 60);
  minutes %= 60;
  return short ? `${hours}:${two(minutes)}` : `${hours}:${two(minutes)}:${two(seconds)}`;
}

function decimal(value) {
  if (value >= 1000) return String(Math.floor(value));
  if (value >= 100) return value.toFixed(1);
  return value.toFixed(2);
}

// metric: true for km and metres, false for miles and feet. clock24: 24-hour clock.
// The coarser form the watch falls back to where the full one is too long (FieldFormatter.shortText), or null
export const shortValue = (key) => SAMPLE[key]?.short ?? null;

export function formatValue(key, metric, clock24 = true) {
  const s = SAMPLE[key];
  if (!s) return "--";
  if (s.text) return s.text;
  if (s.clock) {
    const [h, m] = s.clock;
    if (clock24) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h >= 12 ? "pm" : "am"}`;
  }
  if (s.ms != null) return duration(s.ms, false);
  if (s.metres != null) return decimal(s.metres / (metric ? KM : MILE));
  if (s.pace != null) return duration(((metric ? KM : MILE) / s.pace) * 1000, true);
  if (s.speed != null) return ((s.speed * 3.6) / (metric ? 1 : 1.609344)).toFixed(1);
  if (s.elevation != null) {
    const value = Math.round(metric ? s.elevation : s.elevation / FOOT);
    return s.signed && value > 0 ? `+${value}` : String(value);
  }
  if (s.pressure != null) return metric ? String(Math.round(s.pressure / 100)) : (s.pressure / 3386.389).toFixed(2);
  if (s.pressureChange != null) {
    const value = metric ? (s.pressureChange / 100).toFixed(1) : (s.pressureChange / 3386.389).toFixed(2);
    return s.pressureChange >= 0 ? `+${value}` : value;
  }
  if (s.wind != null) return `${Math.round((s.wind * 3.6) / (metric ? 1 : 1.609344))} ${s.from}`;
  if (s.stride != null) return (metric ? s.stride : s.stride / FOOT).toFixed(2);
  if (s.perDistance != null) return String(Math.floor(s.perDistance * (metric ? KM : MILE)));
  if (s.vertical != null) {
    const perHour = Math.round((s.vertical * 3600) / (metric ? 1 : FOOT));
    return s.signed && perHour > 0 ? `+${perHour}` : String(perHour);
  }
  return "--";
}

// Units shown after a value in the row bands, by Catalogue units kind
export function unitSuffix(kind, metric) {
  return ["", metric ? "km" : "mi", metric ? "/km" : "/mi", metric ? "km/h" : "mph", metric ? "m" : "ft",
    metric ? "m/h" : "ft/h", "%", metric ? "m" : "ft", metric ? "hPa" : "inHg"][kind] ?? "";
}

export function iconFile(field) {
  return `${field.icon}${field.badge ? "_" + field.badge : ""}.svg`;
}
