## The UI words of the HUD (P2-1067): game/data/translations/ui.csv, one row per key (`keys,en`), read once. A key the
## file lacks falls back to the key itself, so a missing word shows as its key and never as an empty line. The file
## is kept as is (ui.csv.import says keep: no Godot translation import), so FileAccess reads it in every run.
## Pure: parse() and word() take no node; tests feed text straight to parse().
extends RefCounted

const PATH := "res://data/translations/ui.csv"

static var _words: Dictionary = {}
static var _loaded := false


## {key: text} from CSV text with a header row whose first column is the key and the second the English text.
## Fields may be quoted ("a, b" and "" for a quote inside). Blank lines and rows with an empty key are skipped.
static func parse(text: String) -> Dictionary:
	var out := {}
	var rows := rows_of(text)
	for i in range(1, rows.size()):
		var r: PackedStringArray = rows[i]
		if r.size() < 2 or r[0].strip_edges() == "":
			continue
		out[r[0].strip_edges()] = r[1]
	return out


## The rows of CSV text, each a PackedStringArray of fields (RFC 4180 quoting; \r\n or \n line ends).
static func rows_of(text: String) -> Array[PackedStringArray]:
	var rows: Array[PackedStringArray] = []
	var row := PackedStringArray()
	var field := ""
	var quoted := false
	var i := 0
	var n := text.length()
	while i < n:
		var c := text[i]
		if quoted:
			if c == "\"":
				if i + 1 < n and text[i + 1] == "\"":
					field += "\""
					i += 1
				else:
					quoted = false
			else:
				field += c
		elif c == "\"":
			quoted = true
		elif c == ",":
			row.append(field)
			field = ""
		elif c == "\n" or c == "\r":
			if c == "\r" and i + 1 < n and text[i + 1] == "\n":
				i += 1
			row.append(field)
			field = ""
			if not (row.size() == 1 and row[0] == ""):
				rows.append(row)
			row = PackedStringArray()
		else:
			field += c
		i += 1
	if field != "" or row.size() > 0:
		row.append(field)
		rows.append(row)
	return rows


## The word for a key, or the key when the file has none (an empty key gives "").
static func word(key: String) -> String:
	if not _loaded:
		load_file(PATH)
	return str(_words.get(key, key))


## Reads a words file (replacing the words read before). False when it is missing or empty.
static func load_file(path: String) -> bool:
	_loaded = true
	var text := FileAccess.get_file_as_string(path)
	_words = parse(text) if text != "" else {}
	return not _words.is_empty()


static func count() -> int:
	if not _loaded:
		load_file(PATH)
	return _words.size()
