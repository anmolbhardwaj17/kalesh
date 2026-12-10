// The minimap's soft roads (P2-1119, reader 2026-12-11: soft wide shapes, not thin hard lines): each road quad carries
// UV.x from -1 to 1 across its width and UV.y the share of the half width that is solid; past it the road fades out
// over a fringe of about 1.6 px at 1080p, so the edges are soft at every zoom.
shader_type canvas_item;

void fragment() {
	float a = 1.0 - smoothstep(UV.y, 1.0, abs(UV.x));
	COLOR.a *= a;
}
