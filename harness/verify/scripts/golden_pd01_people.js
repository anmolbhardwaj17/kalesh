// P2-162: the people and the ambient sound of the golden street (GOLDEN_STREET.md section 6 rows 6 and 10 to 13), in
// the light the game is started with (--query "time=15&people=on" day, "time=19&people=on" dusk, "time=22&people=on"
// night). Since P2-365 a thin wrapper: zone_people.js with zone PD-01 (the views with their class, the ranges and the
// close range targets are harness/data/zone_views.json "PD-01"). params as zone_people.js: shots, only ([views]),
// samples (5), strict.
return await window.__runScript('harness/verify/scripts/zone_people.js', { ...(window.__scriptParams || {}), zone: 'PD-01' });
