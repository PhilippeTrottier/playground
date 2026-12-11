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
uniform vec4 u_wakes[3];
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// Value and analytic gradient: one field evaluation gives smooth normals at every pixel.
vec3 noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 blend = f * f * (3.0 - 2.0 * f);
  vec2 slope = 6.0 * f * (1.0 - f);
  float a = hash(i), b = hash(i + vec2(1,0));
  float c = hash(i + vec2(0,1)), d = hash(i + vec2(1,1));
  return vec3(mix(mix(a,b,blend.x), mix(c,d,blend.x), blend.y),
              mix(b-a,d-c,blend.y) * slope.x,
              mix(c-a,d-b,blend.x) * slope.y);
}
vec3 field(vec2 p) {
  vec3 ripple = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 wake = u_wakes[i];
    if (wake.w > 0.0) {
      vec2 center = wake.xy * u_resolution / min(u_resolution.x, u_resolution.y) * 1.7 * u_scale + u_pointer * 0.35;
      vec2 offset = p - center;
      float d = length(offset);
      float ring = d - wake.z * 1.65;
      float envelope = exp(-ring * ring * 1.6 - wake.z * 0.72);
      float phase = d * 8.0 - wake.z * 11.0;
      float amplitude = envelope * 0.2 * wake.w;
      float slope = amplitude * (8.0 * cos(phase) - 3.2 * ring * sin(phase));
      ripple += vec3(sin(phase) * amplitude, slope * offset / max(d,0.001));
    }
  }
  float t = u_time * 0.13;
  p += vec2(u_seed * 0.017, u_seed * 0.011);
  vec3 warp = noise(p * 1.1 + vec2(t, -t * 0.5));
  warp.yz *= 1.1;
  vec2 dx = vec2(1.0, -0.78 * sin(p.x * 1.2 - t));
  vec2 dy = vec2(0.845 * cos(p.y * 1.3 + t), 1.0);
  p += vec2(sin(p.y * 1.3 + t), cos(p.x * 1.2 - t)) * 0.65;
  float first = p.x * 2.0 + p.y * 0.9 + warp.x * 3.5 + t;
  float second = p.y * 2.5 - p.x * 0.7 + warp.x * 1.5 - t * 0.8;
  vec2 firstSlope = vec2(dot(vec2(2.0,0.9),dx), dot(vec2(2.0,0.9),dy)) + warp.yz * 3.5;
  vec2 secondSlope = vec2(dot(vec2(-0.7,2.5),dx), dot(vec2(-0.7,2.5),dy)) + warp.yz * 1.5;
  vec3 detail = noise(p * 3.2 + t * 0.3);
  vec2 detailSlope = vec2(dot(detail.yz,dx), dot(detail.yz,dy)) * 3.2;
  return vec3(sin(first) + sin(second) * 0.55 + detail.x * 0.12,
              cos(first) * firstSlope + cos(second) * secondSlope * 0.55 + detailSlope * 0.12) + ripple;
}
vec3 spectrum(float t) {
  if (u_palette == 1) return mix(vec3(0.018,0.06,0.15), vec3(0.2,0.95,0.77), 0.5 + 0.5 * cos(t * 6.283));
  if (u_palette == 2) return 0.48 + 0.45 * cos(6.283 * (vec3(0.78,0.4,0.2) * t + vec3(0.0,0.14,0.25)));
  return 0.58 + 0.38 * cos(6.283 * (t * vec3(0.8,0.9,0.7) + vec3(0.0,0.16,0.36)));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - u_resolution * 0.5) / min(u_resolution.x, u_resolution.y);
  vec2 p = uv * 3.4 * u_scale + u_pointer * 0.35;
  vec3 surface = field(p);
  float h = surface.x;
  vec3 n = normalize(vec3(-surface.yz, 0.6));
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
