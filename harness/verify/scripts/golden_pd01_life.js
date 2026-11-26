// P2-161: the life of the golden street, the Red Fort crossing (block PD-01): parked vehicles and moving traffic with
// its signal, GOLDEN_STREET.md section 6 rows 4 to 7 and 9. Since P2-365 a thin wrapper: zone_life.js with zone PD-01
// (the views, the traffic zone pd01, the player's gali and the ranges are harness/data/zone_views.json "PD-01").
// params as zone_life.js: {auto, seed, settle (60 s), full (false: no parked part, no flow and mix checks)}.
return await window.__runScript('harness/verify/scripts/zone_life.js', { ...(window.__scriptParams || {}), zone: 'PD-01' });
