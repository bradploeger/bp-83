// The built-in UNITS program: a unit converter written in TI-BASIC.
// It's generated from the table below so the factors are easy to check; the result is an ordinary
// program the user can open in PRGM ▸ EDIT. Menus follow the TI-83 limit of 7 items, so long lists
// page with MORE › and ‹ BACK.
//
// Each unit is [menu text, name shown with the answer, size in the type's base unit].
// Temperature has no factors; it's converted through kelvins.
type Unit = [string, string, string];
type Kind = { name: string; base?: string; units: Unit[] };

export const KINDS: Kind[] = [
  { name: "VOLUME", base: "LITER", units: [
    ["MILLILITER (ML)", "MILLILITERS", "0.001"], ["LITER (L)", "LITERS", "1"], ["CUBIC METER", "CUBIC METERS", "1000"],
    ["CUBIC CM (CC)", "CUBIC CM", "0.001"], ["CUBIC INCH", "CUBIC INCHES", "0.016387064"], ["CUBIC FOOT", "CUBIC FEET", "28.316846592"],
    ["TEASPOON (US)", "TEASPOONS", "0.00492892159375"], ["TABLESPOON (US)", "TABLESPOONS", "0.01478676478125"],
    ["FLUID OUNCE (US)", "FL OZ (US)", "0.0295735295625"], ["CUP (US)", "CUPS (US)", "0.2365882365"], ["PINT (US)", "PINTS (US)", "0.473176473"],
    ["QUART (US)", "QUARTS (US)", "0.946352946"], ["GALLON (US)", "GALLONS (US)", "3.785411784"], ["GALLON (UK)", "GALLONS (UK)", "4.54609"],
  ] },
  { name: "LENGTH", base: "METER", units: [
    ["MILLIMETER (MM)", "MILLIMETERS", "0.001"], ["CENTIMETER (CM)", "CENTIMETERS", "0.01"], ["METER (M)", "METERS", "1"],
    ["KILOMETER (KM)", "KILOMETERS", "1000"], ["INCH (IN)", "INCHES", "0.0254"], ["FOOT (FT)", "FEET", "0.3048"],
    ["YARD (YD)", "YARDS", "0.9144"], ["MILE (MI)", "MILES", "1609.344"], ["NAUTICAL MILE", "NAUTICAL MILES", "1852"],
  ] },
  { name: "WEIGHT & MASS", base: "KILOGRAM", units: [
    ["MILLIGRAM (MG)", "MILLIGRAMS", "0.000001"], ["GRAM (G)", "GRAMS", "0.001"], ["KILOGRAM (KG)", "KILOGRAMS", "1"],
    ["METRIC TON (T)", "METRIC TONS", "1000"], ["OUNCE (OZ)", "OUNCES", "0.028349523125"], ["POUND (LB)", "POUNDS", "0.45359237"],
    ["STONE (ST)", "STONE", "6.35029318"], ["SHORT TON (US)", "SHORT TONS", "907.18474"], ["LONG TON (UK)", "LONG TONS", "1016.0469088"],
  ] },
  { name: "TEMPERATURE", units: [
    ["CELSIUS (°C)", "°C", ""], ["FAHRENHEIT (°F)", "°F", ""], ["KELVIN (K)", "K", ""], ["RANKINE (°R)", "°R", ""],
  ] },
  { name: "ENERGY", base: "JOULE", units: [
    ["JOULE (J)", "JOULES", "1"], ["KILOJOULE (KJ)", "KILOJOULES", "1000"], ["CALORIE (CAL)", "CALORIES", "4.184"],
    ["KILOCALORIE", "KILOCALORIES", "4184"], ["WATT-HOUR (WH)", "WATT-HOURS", "3600"], ["KILOWATT-HOUR", "KILOWATT-HOURS", "3600000"],
    ["BTU", "BTU", "1055.05585262"], ["THERM (US)", "THERMS", "105480400"], ["FOOT-POUND", "FOOT-POUNDS", "1.3558179483314"],
    ["ELECTRONVOLT", "ELECTRONVOLTS", "1.602176634ᴇ⁻19"],
  ] },
  { name: "AREA", base: "SQUARE METER", units: [
    ["SQ MILLIMETER", "SQ MILLIMETERS", "0.000001"], ["SQ CENTIMETER", "SQ CENTIMETERS", "0.0001"], ["SQ METER", "SQ METERS", "1"],
    ["HECTARE (HA)", "HECTARES", "10000"], ["SQ KILOMETER", "SQ KILOMETERS", "1000000"], ["SQ INCH", "SQ INCHES", "0.00064516"],
    ["SQ FOOT", "SQ FEET", "0.09290304"], ["SQ YARD", "SQ YARDS", "0.83612736"], ["ACRE", "ACRES", "4046.8564224"],
    ["SQ MILE", "SQ MILES", "2589988.110336"],
  ] },
  { name: "VELOCITY & SPEED", base: "METER PER SECOND", units: [
    ["METERS/SECOND", "M/S", "1"], ["KILOMETERS/HOUR", "KM/H", "1/3.6"], ["MILES/HOUR", "MPH", "0.44704"],
    ["FEET/SECOND", "FT/S", "0.3048"], ["KNOT (KN)", "KNOTS", "1852/3600"],
  ] },
  { name: "TIME", base: "SECOND", units: [
    ["NANOSECOND", "NANOSECONDS", "1ᴇ⁻9"], ["MICROSECOND", "MICROSECONDS", "1ᴇ⁻6"], ["MILLISECOND", "MILLISECONDS", "0.001"],
    ["SECOND (S)", "SECONDS", "1"], ["MINUTE (MIN)", "MINUTES", "60"], ["HOUR (H)", "HOURS", "3600"], ["DAY", "DAYS", "86400"],
    ["WEEK", "WEEKS", "604800"], ["MONTH (AVERAGE)", "MONTHS", "2629746"], ["YEAR (365.25 D)", "YEARS", "31557600"],
  ] },
  { name: "POWER", base: "WATT", units: [
    ["WATT (W)", "WATTS", "1"], ["KILOWATT (KW)", "KILOWATTS", "1000"], ["MEGAWATT (MW)", "MEGAWATTS", "1000000"],
    ["HORSEPOWER (HP)", "HORSEPOWER", "745.69987158227"], ["METRIC HP (PS)", "METRIC HP", "735.49875"],
    ["BTU/HOUR", "BTU/H", "0.29307107017222"], ["FOOT-POUND/S", "FT·LBF/S", "1.3558179483314"],
  ] },
  { name: "DATA", base: "BYTE", units: [
    ["BIT", "BITS", "0.125"], ["BYTE (B)", "BYTES", "1"], ["KILOBYTE (KB)", "KILOBYTES", "1000"], ["MEGABYTE (MB)", "MEGABYTES", "1000000"],
    ["GIGABYTE (GB)", "GIGABYTES", "1ᴇ9"], ["TERABYTE (TB)", "TERABYTES", "1ᴇ12"], ["KIBIBYTE (KIB)", "KIBIBYTES", "1024"],
    ["MEBIBYTE (MIB)", "MEBIBYTES", "1048576"], ["GIBIBYTE (GIB)", "GIBIBYTES", "1073741824"], ["TEBIBYTE (TIB)", "TEBIBYTES", "1099511627776"],
  ] },
  { name: "PRESSURE", base: "PASCAL", units: [
    ["PASCAL (PA)", "PASCALS", "1"], ["KILOPASCAL (KPA)", "KILOPASCALS", "1000"], ["BAR", "BAR", "100000"], ["ATMOSPHERE (ATM)", "ATMOSPHERES", "101325"],
    ["PSI", "PSI", "6894.7572931684"], ["MM OF MERCURY", "MMHG", "133.322387415"], ["IN OF MERCURY", "INHG", "3386.389"], ["TORR", "TORR", "101325/760"],
  ] },
  { name: "ANGLE", base: "DEGREE", units: [
    ["DEGREE (°)", "DEGREES", "1"], ["RADIAN (RAD)", "RADIANS", "180/π"], ["GRADIAN (GRAD)", "GRADIANS", "0.9"],
    ["ARCMINUTE (')", "ARCMINUTES", "1/60"], ["ARCSECOND (\")", "ARCSECONDS", "1/3600"], ["REVOLUTION", "REVOLUTIONS", "360"],
  ] },
];

const IDX = "0123456789ABCDEF";
const q = (s: string) => `"${s.replace(/"/g, "''")}"`; // a TI string can't hold a double quote

/** split items into TI menus of at most 7, adding ‹ BACK / MORE › between pages */
function pages<T>(items: T[]): T[][] {
  if (items.length <= 7) return [items];
  const out: T[][] = []; let i = 0;
  while (i < items.length) {
    const first = out.length === 0, room = 7 - (first ? 1 : 2); // MORE, or BACK + MORE
    const rest = items.length - i, lastRoom = first ? 7 : 6;    // a last page only needs BACK
    if (!first && rest <= lastRoom) { out.push(items.slice(i)); break; }
    out.push(items.slice(i, i + room)); i += room;
  }
  return out;
}

/** menu picks that reach item k of n items (MORE › is the last item of a page that has one) */
export function picksFor(n: number, k: number): number[] {
  const pg = pages(Array.from({ length: n }, (_, i) => i)), out: number[] = [];
  for (let p = 0; p < pg.length; p++) {
    const at = pg[p].indexOf(k);
    if (at >= 0) { out.push(at); return out; }
    out.push(pg[p].length + (p > 0 ? 1 : 0)); // MORE ›, after BACK on later pages
  }
  return out;
}
/** the program text, one statement per line */
export function unitsProgram(): string {
  const L: string[] = [];
  const P = (...s: string[]) => L.push(...s);
  // main menu: 12 types over three pages of four, with BACK, MORE and QUIT
  const cats = KINDS.map((k, i) => ({ text: k.name, lbl: "Z" + "ABCDEFGHIJKL"[i] }));
  P("ClrHome");
  for (let pg = 0; pg < 3; pg++) {
    const items = cats.slice(pg * 4, pg * 4 + 4).flatMap(c => [q(c.text), c.lbl]);
    if (pg > 0) items.push(q("‹ BACK"), "M" + pg);
    if (pg < 2) items.push(q("MORE ›"), "M" + (pg + 2));
    items.push(q("QUIT"), "QQ");
    P(`Lbl M${pg + 1}`, `Menu(${q(`UNITS ${pg + 1}/3`)},${items.join(",")})`);
  }
  KINDS.forEach((k, ci) => {
    const c = "ABCDEFGHIJKL"[ci];
    P(`Lbl Z${c}`, `${q(k.name)}→Str7`);
    // quantity, then the input unit (W=1) and the output unit (W=2) from the same menus
    P(`Lbl V${c}`, "ClrHome", "Disp Str7", `Input ${q("QUANTITY? ")},Q`, "1→W", `${q("FROM UNIT")}→Str0`);
    const units = k.units.map((u, ui) => ({ text: u[0], lbl: c + IDX[ui] }));
    const pg = pages(units);
    const pl = (n: number) => (n === 0 ? `W${c}` : n === 1 ? `X${c}` : `Y${c}`);
    pg.forEach((items, n) => {
      const args = items.flatMap(u => [q(u.text), u.lbl]);
      if (n > 0) args.push(q("‹ BACK"), pl(n - 1));
      if (n < pg.length - 1) args.push(q("MORE ›"), pl(n + 1));
      P(`Lbl ${pl(n)}`, `Menu(Str0,${args.join(",")})`);
    });
    k.units.forEach((u, ui) => P(`Lbl ${c}${IDX[ui]}`, `${ui + 1}→K:${q(u[1])}→Str9:Goto P${c}`));
    P(`Lbl P${c}`, "If W=1", "Then", "K→U:Str9→Str8:2→W", `${q("TO UNIT")}→Str0`, `Goto W${c}`, "End", "K→V");
    if (k.name === "TEMPERATURE") {
      // through kelvins: °C, °F, K, °R
      P("(U=1)*(Q+273.15)+(U=2)*((Q-32)*5/9+273.15)+(U=3)*Q+(U=4)*Q*5/9→T");
      P("(V=1)*(T-273.15)+(V=2)*((T-273.15)*9/5+32)+(V=3)*T+(V=4)*T*9/5→R");
    } else {
      const f = (v: string) => k.units.map((u, ui) => `(${v}=${ui + 1})*${u[2].includes("/") ? `(${u[2]})` : u[2]}`).join("+");
      P(`${f("U")}→F`, `${f("V")}→G`, "Q*F/G→R");
    }
    P("ClrHome", "Disp Str7,Q,Str8", `Disp ${q("=")},R,Str9`, "Pause",
      `Menu(${q("AGAIN?")},${q("CONVERT MORE")},V${c},${q("NEW TYPE")},M1,${q("QUIT")},QQ)`);
  });
  P("Lbl QQ", "ClrHome");
  return L.join("\n");
}
