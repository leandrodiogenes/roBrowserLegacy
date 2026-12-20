#version 300 es
precision highp float;

in vec2 vTextureCoord;
in vec4 vSpriteColor;
out vec4 fragColor;

uniform sampler2D uDiffuse;

uniform bool  uFogUse;
uniform float uFogNear;
uniform float uFogFar;
uniform vec3  uFogColor;

void main(void) {
	// Drop a texture's black background, not a layer tinted black: a white
	// shape coloured (0, 0, 0) is a shadow or a print, drawn by alpha blending.
	vec4 texel = texture( uDiffuse, vTextureCoord.st );
	if ( texel.a == 0.0 || (texel.r == 0.0 && texel.g == 0.0 && texel.b == 0.0) ) {
		discard;
	}
	fragColor = texel * vSpriteColor;
	if ( fragColor.a == 0.0 ) {
		discard;
	}

	if ( uFogUse ) {
		float depth     = gl_FragCoord.z / gl_FragCoord.w;
		float fogFactor = clamp((depth - uFogNear) / max(uFogFar - uFogNear, 0.0001), 0.0, 1.0);
		fragColor    = mix( fragColor, vec4( uFogColor, fragColor.w ), fogFactor );
	}
}