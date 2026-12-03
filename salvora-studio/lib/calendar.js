// 📅 US dates that move our audience (women 40+, stressed, poor sleep). Passed to the prompts. No credits.
const nth = (y, m, dow, n) => { const d = new Date(y, m, 1); d.setDate(1 + ((dow - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
const lastDow = (y, m, dow) => { const d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() - dow + 7) % 7)); return d; };

function events(y) {
  return [
    [new Date(y, 0, 1), "New Year's: fresh-start routines, 'this year I finally sleep'"],
    [nth(y, 0, 1, 3), 'Blue Monday season (mid-January slump, low energy)'],
    [new Date(y, 1, 14), "Valentine's Day (self-care, 'love yourself first')"],
    [nth(y, 2, 0, 2), 'Daylight saving time starts (lost hour of sleep, groggy week)'],
    [nth(y, 4, 0, 2), "Mother's Day (moms who never rest)"],
    [lastDow(y, 4, 1), 'Memorial Day weekend (start of summer)'],
    [new Date(y, 6, 4), 'Fourth of July (heat, BBQ, late nights)'],
    [new Date(y, 7, 15), 'Back to school (mom stress, new routines)'],
    [nth(y, 8, 1, 1), 'Labor Day (end of summer, back to routine)'],
    [nth(y, 10, 0, 1), 'Daylight saving time ends (dark evenings, winter blues)'],
    [nth(y, 10, 4, 4), 'Thanksgiving (family stress, heavy meals, hosting)'],
    [lastDow(y, 10, 5), 'Black Friday / Cyber Monday (deals: good moment for sales videos)'],
    [new Date(y, 11, 24), 'Christmas (holiday stress, busy moms, gift for yourself)'],
    [new Date(y, 11, 31), "New Year's Eve (resolutions, reset)"],
  ];
}

function season(d) {
  const m = d.getMonth();
  if (m === 10 || m === 11) return 'holiday season: busiest, most stressful weeks of the year for moms; short dark days; cozy kitchen content';
  if (m <= 1) return 'winter: dark mornings, low energy, new-year routines, cozy warm drinks';
  if (m >= 5 && m <= 7) return 'summer: heat, kids at home, late nights, iced drinks';
  return m <= 4 ? 'spring: fresh start, energy, decluttering, allergies' : 'fall: back to routine, pumpkin season, earlier nights';
}

function upcoming(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const soon = [...events(now.getFullYear()), ...events(now.getFullYear() + 1)]
    .filter(([d]) => d >= today && d - now < 30 * 86400000)
    .map(([d, t]) => `${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}: ${t}`);
  return `Today is ${now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} (US). Season: ${season(now)}.` +
    (soon.length ? ` Coming up: ${soon.join(' · ')}.` : '');
}

module.exports = { upcoming };
