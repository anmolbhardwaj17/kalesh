// Cold first boot rule (P2-1062). verify's judged boot is the first game run after typecheck, npm test and the import,
// on a 16 GB machine that swaps (10 GB of swap used, 2026-12-09): that boot reads the city's files and compiles its
// pipelines cold, and lands anywhere from 5.5 to 13.6 s on the same commit, while the next boot of the same tree reads
// 5.5 to 7 s. A bisect of the 10424 ms red quick (33f7f4c49) found no merge that added a stable cost: warm boots of
// c91b057c6, 33f7f4c49 and 7cfe091e8 all read 5.5 to 7 s, and each commit gave a 10 s first boot in one of its sets.
// So a boot that fails only its load time budget is booted once more, and the second (warm) boot is judged; the cold
// time is kept on the report (boot.coldMs) and printed as a warning. A real regression fails both boots.
// Pure helpers; verify.mjs does the reboot.

/** True when a ready boot failed only on its load time budget: worth one warm reboot. Pure. */
export function wantsWarmReboot({ readyOk, fails }) {
  if (!readyOk || !Array.isArray(fails) || !fails.length) return false;
  return fails.every((f) => /^load time /.test(String(f)));
}

/** The warning line of a cold first boot and the warm boot judged in its place. Pure. */
export function coldBootLine(coldMs, warmMs, failMs) {
  return `boot: cold first boot ${Math.round(coldMs)} ms was over the fail budget ${failMs} ms; booted once more, the warm boot ${Math.round(warmMs)} ms is judged (P2-1062)`;
}
