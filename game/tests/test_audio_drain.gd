## Quiet quit (P2-691, game/audio/audio_drain.gd): a stopped audio player's playback stays with the AudioServer until a
## later main loop iteration frees it, so a quit right after the stop leaks the playback and its stream ("2 resources
## still in use at exit": the engine loops d22_*.wav in platform_fit). drain() stops every player and waits until the
## server has let go: the stream's reference count falls back to the test's own reference.
extends RefCounted

const Check := preload("res://tests/check.gd")
const AudioDrain := preload("res://audio/audio_drain.gd")
const WAV := "res://audio/placeholder/engine/d22_idle_on.wav"

var t
var tree: SceneTree


func _player(stream: AudioStream) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.stream = stream
	p.volume_db = -80.0
	tree.root.add_child(p)
	p.play()
	return p


func test_a_stopped_player_still_holds_its_stream_until_the_server_frees_it() -> void:
	var w: AudioStream = load(WAV)
	t.ok(w != null, "the engine loop %s loads" % WAV)
	if w == null:
		return
	var base := w.get_reference_count()
	var p := _player(w)
	await tree.process_frame
	t.ok(p.playing and w.get_reference_count() > base, "a playing player and its playback hold the stream (%d refs over %d)" % [w.get_reference_count(), base])
	# what a quit did before P2-691: the tree's teardown stops the player and nothing frees the playback after it
	p.stop()
	p.stream = null
	var held := w.get_reference_count()
	t.ok(held > base, "right after stop() the AudioServer's playback still holds the stream (%d refs over %d): a quit now leaks it" % [held, base])
	var n := await AudioDrain.drain(tree)
	t.ok(n == 0, "the player was stopped already, drain stops nothing more (%d)" % n)
	t.ok(w.get_reference_count() == base, "after drain() the server has freed the playback (%d refs, want %d)" % [w.get_reference_count(), base])
	p.free()


func test_drain_stops_every_kind_of_player_and_frees_their_playbacks() -> void:
	var w: AudioStream = load(WAV)
	if w == null:
		t.ok(false, "the engine loop %s loads" % WAV)
		return
	var base := w.get_reference_count()
	var a := _player(w)
	var holder := Node3D.new()
	tree.root.add_child(holder)
	var b := AudioStreamPlayer3D.new()
	b.stream = w
	b.volume_db = -80.0
	holder.add_child(b)
	b.play()
	var c := AudioStreamPlayer2D.new()
	c.stream = w
	c.volume_db = -80.0
	tree.root.add_child(c)
	c.play()
	# no frame between play() and drain(): the 2D and 3D players start on the server only at their next physics tick,
	# which drain() waits for before it stops them (a stop before that tick would leave an ownerless playback)
	t.ok(a.playing and b.playing and c.playing and w.get_reference_count() > base, "three playing players hold the stream (%d refs over %d)" % [w.get_reference_count(), base])
	var t0 := Time.get_ticks_msec()
	var n := await AudioDrain.drain(tree)
	var ms := Time.get_ticks_msec() - t0
	t.ok(n == 3, "drain stopped the plain, the 2D and the 3D player (%d)" % n)
	t.ok(not a.playing and not b.playing and not c.playing and a.stream == null, "no player plays or keeps a stream after drain")
	t.ok(w.get_reference_count() == base, "every playback is freed (%d refs, want %d)" % [w.get_reference_count(), base])
	t.ok(ms < AudioDrain.CAP_MS, "the drain took %d ms (cap %d)" % [ms, AudioDrain.CAP_MS])
	a.free()
	holder.free()
	c.free()

