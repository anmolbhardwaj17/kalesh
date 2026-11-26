// P2-146: the fixed views of the golden street, the Red Fort crossing (block PD-01), harness/design/GOLDEN_STREET.md
// section "Fixed views". Since P2-365 a thin wrapper: zone_views.js with zone PD-01 (the ten views are
// harness/data/zone_views.json "PD-01" views). Every golden street task and its verifier shoot these same frames, in
// the light the game is started with (--query "time=15" day, "time=19" dusk, "time=22" night); each shot is named
// <view>_<light>. params as zone_views.js: only ([views]), pose (true: stage the one view of `only`, no shot).
// Use: node harness/bin/shoot.mjs --query "time=15" --hud off --zone PD-01 --script harness/verify/scripts/golden_pd01_views.js
return await window.__runScript('harness/verify/scripts/zone_views.js', { ...(window.__scriptParams || {}), zone: 'PD-01' });
