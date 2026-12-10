export const vertex = `#version 300 es
in vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

export const fragment = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_time;
uniform float u_seed;
uniform float u_scale;
uniform int u_palette;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float field(vec2 p) {
  float t = u_time * 0.13;
  p += vec2(u_seed * 0.017, u_seed * 0.011);
  float warp = noise(p * 1.1 + vec2(t, -t * 0.5));
  p += vec2(sin(p.y * 1.3 + t), cos(p.x * 1.2 - t)) * 0.65;
  float folds = sin(p.x * 2.0 + p.y * 0.9 + warp * 3.5 + t);
  folds += sin(p.y * 2.5 - p.x * 0.7 + warp * 1.5 - t * 0.8) * 0.55;
  return folds + noise(p * 3.2 + t * 0.3) * 0.12;
}
vec3 spectrum(float t) {
  if (u_palette == 1) return mix(vec3(0.018,0.06,0.15), vec3(0.2,0.95,0.77), 0.5 + 0.5 * cos(t * 6.283));
  if (u_palette == 2) return 0.48 + 0.45 * cos(6.283 * (vec3(0.78,0.4,0.2) * t + vec3(0.0,0.14,0.25)));
  return 0.58 + 0.38 * cos(6.283 * (t * vec3(0.8,0.9,0.7) + vec3(0.0,0.16,0.36)));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - u_resolution * 0.5) / min(u_resolution.x, u_resolution.y);
  vec2 p = uv * 3.4 * u_scale + u_pointer * 0.35;
  float h = field(p);
  float e = 0.012;
  vec3 n = normalize(vec3((h - field(p + vec2(e,0))) / e,
                          (h - field(p + vec2(0,e))) / e, 0.6));
  vec3 light = normalize(vec3(-0.5,0.8,1.1));
  float diffuse = max(dot(n, light), 0.0);
  float specular = pow(max(dot(reflect(-light,n), vec3(0,0,1)), 0.0), 42.0);
  float fresnel = pow(1.0 - abs(n.z), 2.0);
  vec3 color = spectrum(h * 0.24 + n.x * 0.16 + n.y * 0.12 + u_time * 0.008);
  color *= 0.16 + diffuse * 0.8;
  color += spectrum(h * 0.18 + 0.4) * fresnel * 0.25;
  color += vec3(1.0,0.95,0.9) * specular * 0.9;
  float ribbon = pow(0.5 + 0.5 * sin(h * 7.0 + u_time * 0.07), 12.0);
  color += spectrum(h * 0.3 + 0.7) * ribbon * 0.16;
  float vignette = 1.0 - smoothstep(0.15,1.5,length(uv * vec2(0.7,1.0))) * 0.45;
  color *= vignette;
  color += (hash(gl_FragCoord.xy) - 0.5) / 180.0;
  outColor = vec4(pow(max(color,0.0),vec3(0.86)),1.0);
}
`;
