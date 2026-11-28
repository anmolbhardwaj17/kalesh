## Quiet quit (P2-691): stops every audio player in the tree and waits until the AudioServer has let go of their
## playbacks, so a quit leaks nothing. A player still playing when the tree is torn down hands its playback to the
## AudioServer to fade out; the server frees it only in a later main loop iteration (AudioServer.update), and at quit
## there is none, so the playback and its stream stay referenced: Godot prints "ERROR: N resources still in use at
## exit" (the engine loops res://audio/placeholder/engine/*.wav, platform_fit) and "N ObjectDB instances were leaked".
## The mix thread fades a stopped playback within one mix buffer; the main loop frees it in the frame after. So: stop,
## then wait at least MIN_FRAMES frames and DRAIN_MS of real time (headless frames can take well under a millisecond).
extends RefCounted

const MIN_FRAMES := 3
const DRAIN_MS := 120
const CAP_MS := 1000


## Stops every AudioStreamPlayer, AudioStreamPlayer2D and AudioStreamPlayer3D under `root` that holds a stream and
## drops the stream, so nothing restarts it in the frames before the quit. Returns how many were stopped.
static func stop_all(root: Node) -> int:
	if root == null:
		return 0
	var n := 0
	var stack: Array[Node] = [root]
	while not stack.is_empty():
		var node: Node = stack.pop_back()
		if node is AudioStreamPlayer or node is AudioStreamPlayer2D or node is AudioStreamPlayer3D:
			if node.get("stream") != null:
				node.call("stop")
				node.set("stream", null)
				n += 1
		stack.append_array(node.get_children(true))
	return n


## stop_all, then the frames and real time the AudioServer needs to free the playbacks (await it before tree.quit()).
## A player that its owner starts again meanwhile (a sim tick of the engine note) is stopped again and the wait starts
## over, up to CAP_MS in all. Returns how many stops it made.
static func drain(tree: SceneTree) -> int:
	if tree == null:
		return 0
	# a 2D or 3D player hands its playback to the server on its next physics tick, and a stop() before that tick leaves
	# the deferred start to run later with no owner (the playback then plays on, held by the server). The tree's
	# physics_frame signal comes before the nodes' physics step of that tick, so two ticks pass before the stop.
	for i in 2:
		await tree.physics_frame
	var n := stop_all(tree.root)
	var t_start := Time.get_ticks_msec()
	var t_quiet := t_start
	var frames := 0
	while Time.get_ticks_msec() - t_start < CAP_MS:
		await tree.process_frame
		frames += 1
		var again := stop_all(tree.root)
		if again > 0:
			n += again
			t_quiet = Time.get_ticks_msec()
			frames = 0
		elif frames >= MIN_FRAMES and Time.get_ticks_msec() - t_quiet >= DRAIN_MS:
			break
	return n
