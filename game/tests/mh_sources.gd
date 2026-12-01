## P2-741: the MakeHuman sources a few tests load (game/characters/mh_src/, gitignored: tools/characters/crowd_build.mjs
## and mh_dress.mjs import them from assets_inbox/characters_raw/makehuman_*, which only the main checkout holds).
## A worktree without them (a second lane, a verify snapshot without its clone) skips those tests with a WARN SKIP line;
## the main checkout never skips: there missing sources fail the test, so a lost import is never a silent pass.
extends RefCounted

const Check := preload("res://tests/check.gd")
const DIR := "res://characters/mh_src/"


## Whether the test should stop here: true when a source of `paths` is missing. In a worktree it prints a WARN SKIP
## line and adds no failure; in the main checkout it fails the test with `why` (how to import the sources).
static func skip(t: Check, paths: Array, test: String, why: String) -> bool:
	var missing := paths.filter(func(p: String) -> bool: return not ResourceLoader.exists(p))
	if missing.is_empty():
		return false
	if is_main_checkout():
		var more := " and %d more" % (missing.size() - 3) if missing.size() > 3 else ""
		t.ok(false, "%s (missing %s%s)" % [why, ", ".join(missing.slice(0, 3)), more])
	else:
		print("    WARN SKIP %s: no MakeHuman sources in this worktree (%s missing; main checkout only, P2-741)" % [test, missing[0]])
		t.skip("no MakeHuman sources in this worktree")
	return true


## The main checkout keeps .git as a folder beside game/; a git worktree has a .git file there.
static func is_main_checkout() -> bool:
	return DirAccess.dir_exists_absolute(ProjectSettings.globalize_path("res://").path_join("../.git"))
