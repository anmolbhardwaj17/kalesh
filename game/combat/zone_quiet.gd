## Quiet ground for the player (P2-1165, GAME.md "Respect rule", pillar "Filmi, never cheap"): what the player sees
## of the no-combat zones (game/data/no_combat_zones.json, combat_protect.gd) in play. The core refuses the attack; this
## keeps the zone the player stands in (step(), each tick from player_fighter.gd with the core's place) and answers when
## the caption row shows the line 'Not here' (ui.csv zone_not_here): at the first refused attack press after the
## player enters a zone, once per entry (a refusal for a target standing in a zone shows once per zone until the
## player's own zone changes). While the player stands in a zone the weapon card shows the weapon lowered.
## Pure: no scene, node or autoload access; player_fighter.gd plays the line (line()) and sets the card.
extends RefCounted

const KEY := "zone_not_here"
## Sim seconds the line stays on the caption row.
const LINE_S := 2.0

## The zone the player stands in now ("" none).
var zone := ""
## Zone entries, refused presses and lines shown since the start (the hook reads them).
var entries := 0
var refused := 0
var shown := 0
## The zone the line last showed for in this entry ("" none yet).
var _shown_for := ""


## The zone the player stands in this tick: "enter" (a new zone), "leave" (out of every zone) or "" (no change).
func step(z: String) -> String:
	if z == zone:
		return ""
	zone = z
	_shown_for = ""
	if z == "":
		return "leave"
	entries += 1
	return "enter"


## An attack refused for the no-combat zone `z` (the player's or its target's): true when the line shows now.
func refuse(z: String) -> bool:
	refused += 1
	var at := z if z != "" else zone
	if at == "" or at == _shown_for:
		return false
	_shown_for = at
	shown += 1
	return true


## The weapon card shows the weapon lowered.
func lowered() -> bool:
	return zone != ""


## The caption line of the line player (missions/lines.gd model.play): Hinglish only, no speaker, no voice.
static func line(text: String) -> Dictionary:
	return {"id": KEY, "set": "ui", "speaker": "", "hi": "", "romanized": text, "hinglish": text, "en": text,
		"sec": LINE_S, "voice": ""}


func info() -> Dictionary:
	return {"zone": zone, "entries": entries, "refused": refused, "shown": shown, "lowered": lowered()}
