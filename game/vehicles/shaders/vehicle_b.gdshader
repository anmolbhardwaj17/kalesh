// Vehicle body material (P2-054), stylised B: one material per vehicle body. The build (tools/vehicles/build.mjs) bakes
// each part's colour into COLOR (sRGB encoded: Godot keeps vertex colour in 8 bits) or an atlas cell (UV), its class into UV2.x and ambient occlusion into UV2.y.
// UV2.x adds 32 when the part is cut out by the atlas alpha (a lattice, a mesh panel; near only, where the atlas draws)
// and 16 when the part is textured: near the camera it draws the atlas (the colour factor is baked into the
// cell), past about 16 m and on LOD1 and beyond only COLOR, which holds the texture's colour around each vertex.
// Classes: 0 paint, 1 trim, 2 dark, 3 metal, 4 interior, 5 head lamp, 6 tail lamp, 7 amber lamp, 8 plate, 10 tyre.
// Paint is repainted to `paint` (alpha 0 keeps the model's own) relative to `paint_ref`, the model's mean paint
// luminance. Detail: a fine grain on every surface; wear: dust on the lower body and sills (older vehicles only).
// Back faces: the build adds a flipped copy of a double-sided part where its back is seen from outside. Any other back
// face seen (through a shut line or a gap into a stripped engine bay) draws near black, like a shadowed cavity; an
// interior part's back face is not drawn (a roof liner must not show through the roof).
// Lamps light at night from the kit_night global. Works on MeshInstance3D and MultiMesh alike (no instance uniforms).
shader_type spatial;
render_mode cull_disabled;

uniform sampler2D atlas : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform bool use_atlas = false;
uniform vec4 paint : source_color = vec4(0.0);
uniform float paint_ref = 0.4;
uniform float wear : hint_range(0.0, 1.0) = 0.0;
global uniform float kit_night;

varying float v_cls;
varying float v_tex;
varying float v_cut;
varying float v_ao;
varying vec3 v_pos;

float hash3(vec3 p) {
	p = fract(p * 0.3183099 + 0.1);
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float vnoise(vec3 x) {
	vec3 i = floor(x);
	vec3 f = fract(x);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

vec3 srgb_to_lin(vec3 c) {
	return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

void vertex() {
	v_cls = mod(UV2.x, 16.0);
	v_tex = mod(floor(UV2.x / 16.0 + 0.01), 2.0);
	v_cut = step(31.5, UV2.x);
	v_ao = UV2.y;
	v_pos = VERTEX;
}

void fragment() {
	vec3 alb = srgb_to_lin(COLOR.rgb);
	if (use_atlas && v_tex > 0.5) {
		float near = 1.0 - smoothstep(10.0, 16.0, length(VERTEX));
		if (near > 0.0) {
			vec4 tx = texture(atlas, UV);
			if (v_cut > 0.5 && tx.a < 0.5 && near > 0.5) {
				discard;
			}
			alb = mix(alb, tx.rgb, near);
		}
	}
	int c = int(round(v_cls));
	if (!FRONT_FACING && c == 4) {
		discard;
	}
	float rough = 0.55;
	float metal = 0.0;
	float spec = 0.5;
	vec3 emit = vec3(0.0);
	float grain = vnoise(v_pos * 37.0) * 0.6 + vnoise(v_pos * 9.0) * 0.4;
	if (c == 0) {
		if (paint.a > 0.0) {
			float l = dot(alb, vec3(0.2126, 0.7152, 0.0722));
			alb = paint.rgb * clamp(l / max(paint_ref, 0.005), 0.35, 1.5);
		}
		// glossy paint from roughness and specular (no clearcoat: one less lighting path for every vehicle)
		rough = 0.24 + grain * 0.06;
		spec = 0.65;

	} else if (c == 1) {
		rough = 0.5 + grain * 0.15;
	} else if (c == 2) {
		rough = 0.68 + grain * 0.12;
	} else if (c == 3) {
		metal = 0.8;
		rough = 0.28 + grain * 0.1;
	} else if (c == 4) {
		rough = 0.85;
	} else if (c == 5) {
		rough = 0.12;
		spec = 0.8;
		emit = vec3(1.0, 0.93, 0.78) * 2.2 * kit_night;
	} else if (c == 6) {
		rough = 0.15;
		emit = vec3(1.0, 0.08, 0.04) * 1.2 * kit_night;
	} else if (c == 7) {
		rough = 0.15;
	} else if (c == 8) {
		rough = 0.45;
	} else if (c == 10) {
		rough = 0.88 + grain * 0.08;
		alb *= 0.92;
	}
	if (c != 5 && c != 6) {
		alb *= 0.955 + 0.09 * grain;
	}
	// dust: lower body, sills and arches, broken up; never on lamps
	if (wear > 0.0 && c != 5 && c != 6 && c != 7) {
		float low = 1.0 - smoothstep(0.12, 0.85, v_pos.y);
		float d = clamp(low * 0.9 + (vnoise(v_pos * 2.7) - 0.5) * 0.9, 0.0, 1.0) * wear;
		alb = mix(alb, vec3(0.36, 0.31, 0.25), d * 0.7);
		rough = mix(rough, 0.92, d);
		
	}
	alb *= mix(0.72, 1.0, v_ao);
	if (!FRONT_FACING) {
		alb = vec3(0.015);
		rough = 1.0;
		spec = 0.0;
		emit = vec3(0.0);
		
	}
	ALBEDO = alb;
	ROUGHNESS = rough;
	METALLIC = metal;
	SPECULAR = spec;
	AO = mix(0.35, 1.0, v_ao);
	AO_LIGHT_AFFECT = 0.15;
	EMISSION = emit;
}
