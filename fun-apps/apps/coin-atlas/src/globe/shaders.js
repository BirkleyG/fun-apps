export const MAX_IMPACTS = 12;

const HEAD = `#version 300 es
precision highp float;
`;

export const VERT = `${HEAD}
layout(location=0) in vec2 aRel;      // longitude relative to view centre, latitude (radians)
uniform vec2 uCentre, uOffset, uScale; // view lon/lat; clip-space centre; clip units per radian
uniform float uMorph;
out vec2 vLL; out vec3 vN;
void main(){
  float c = cos(aRel.y);
  float s0 = sin(uCentre.y), c0 = cos(uCentre.y);
  vec3 n = vec3(c*sin(aRel.x), c0*sin(aRel.y)-s0*c*cos(aRel.x), s0*sin(aRel.y)+c0*c*cos(aRel.x));
  vec2 flatP = vec2(aRel.x, aRel.y-uCentre.y);
  vec2 p = mix(n.xy, flatP, uMorph);
  float z = mix(n.z, 0.6, uMorph);
  gl_Position = vec4(uOffset + p*uScale, -z*0.5, 1.0);
  vLL = vec2(aRel.x+uCentre.x, aRel.y);
  vN = n;
}`;

export const FRAG = `${HEAD}
in vec2 vLL; in vec3 vN;
uniform sampler2D uGeo, uField, uPaintA, uPaintB, uGlowA, uGlowB;
uniform float uMorph, uTime, uBright, uPxRad;
uniform int uCount;
uniform vec4 uImpact[${MAX_IMPACTS}];  // unit vector, radius
uniform vec2 uProg[${MAX_IMPACTS}];    // progress, wetness
out vec4 outColor;
const float PI = 3.14159265;

float hash(vec3 p){ p = fract(p*0.3183099+vec3(.1,.2,.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+11.7; a*=.5; } return s; }
float line(float v, float at){ float w=fwidth(v)+1e-5; return 1.0-smoothstep(0.0,1.6,abs(v-at)/w); }

void main(){
  vec2 uv = vec2(vLL.x/(2.0*PI)+0.5, 0.5-vLL.y/PI);
  float cl = cos(vLL.y);
  vec3 P = vec3(cl*cos(vLL.x), cl*sin(vLL.x), sin(vLL.y));
  vec3 N = normalize(mix(normalize(vN), vec3(0,0,1), uMorph));

  vec2 geo = texture(uGeo, uv).rg;       // land, border ink
  vec2 field = texture(uField, uv).rg;   // blurred coast, blurred borders
  float land = smoothstep(.35,.65,geo.r);

  // ---- sea: deep Prussian ink with engraved water-lines hugging the coast
  float wob = noise(P*42.0)*.018;
  float w = field.r + wob;
  vec3 sea = mix(vec3(.018,.075,.092), vec3(.030,.128,.142), smoothstep(.0,.5,field.r));
  float lines = line(w,.40)*.55 + line(w,.29)*.42 + line(w,.19)*.30 + line(w,.105)*.2 + line(w,.045)*.13;
  sea += vec3(.20,.37,.36)*lines*.55;
  vec2 g = abs(fract(vec2(vLL.x,vLL.y)/(PI/12.0)+.5)-.5)/fwidth(vec2(vLL.x,vLL.y)/(PI/12.0));
  sea += vec3(.10,.20,.20)*(1.0-smoothstep(0.,1.2,min(g.x+step(1.45,abs(vLL.y))*9.,g.y)))*.55;

  // ---- unlit land: bare laid paper in the dark
  float grain = noise(P*vec3(220.,220.,520.));
  float mott = fbm(P*8.0);
  vec3 bare = vec3(.108,.118,.112)*(.82+.36*mott) + (grain-.5)*.014;

  // ---- paint: before/after layers, revealed by each impact running outward
  float reveal = 0.0, front = 0.0, wet = 0.0;
  for(int i=0;i<uCount;i++){
    float R = uImpact[i].w, pr = uProg[i].x;
    vec3 rel = P-uImpact[i].xyz;
    float d = length(rel);
    if(d > R*2.4) continue;
    float k = clamp(2.6/R, 1.2, 70.0);
    float n = fbm(rel*k + float(i)*5.3) - .47;
    float fingers = noise(normalize(rel+1e-5)*5.5 + float(i)*3.1) - .5;
    float dd = d*(1.0 + n*1.15) + fingers*R*.30*smoothstep(0.,.5,d/R);
    float f = pr*R*1.75;
    float s = R*.045 + 1.5/uPxRad;
    float r = 1.0 - smoothstep(f-s, f, dd);
    reveal = max(reveal, r);
    front = max(front, r*smoothstep(f-R*.26, f-s, dd)*uProg[i].y);
    wet = max(wet, r*uProg[i].y);
  }
  vec3 pa = texture(uPaintA, uv).rgb, pb = texture(uPaintB, uv).rgb;
  vec4 ga = texture(uGlowA, uv), gb = texture(uGlowB, uv);
  vec3 pig = mix(pa, pb, reveal);
  vec4 glow = mix(ga, gb, smoothstep(0.,1.,reveal));
  float a = smoothstep(.10,.34,max(pig.r,max(pig.g,pig.b)))*land;
  float L = clamp(glow.a,0.,1.);

  float strokes = fbm(vec3(P.xy*30.0, P.z*95.0));       // brush drag
  float pool = smoothstep(.02,.42,field.g);              // pigment settles at the edges
  vec3 p = pig*(.74+.52*mott)*(.86+.28*strokes);
  p = mix(p, pig*pig*.95, pool*.62);
  float body = clamp(mix(.62,1.0,smoothstep(.2,.7,L)) + (mott-.5)*(1.0-L)*.9, .3, 1.0);
  vec3 col = mix(bare, p, body);
  col *= mix(.80,1.28,L);

  // relief for gloss
  float h = noise(P*13.0)*.5 + mott*.5 + front*.5;
  vec3 bump = normalize(N + vec3(-dFdx(h), dFdy(h), 0.)*uPxRad*.011*(1.0+wet));
  vec3 Ld = normalize(vec3(-.45,.62,.78));
  float spec = pow(max(dot(reflect(-Ld,bump),vec3(0,0,1)),0.), 26.0);

  // gold leaf on the most collected countries
  float leaf = smoothstep(.86,.98,L)*smoothstep(.50,.56,fbm(P*58.0)+pool*.10);
  float twk = .75+.5*noise(P*160.0+vec3(uTime*.25));
  col = mix(col, vec3(1.0,.76,.30)*(.72+.7*strokes)*twk, leaf*.85);

  vec3 landCol = mix(bare, col, a);
  float ink = geo.g*land;
  landCol = mix(landCol, mix(vec3(.30,.33,.30), pig*.18, a), ink*mix(.55,.8,a));

  float diff = max(dot(N,Ld),0.);
  float shade = mix(.34+.86*diff, 1.0, uMorph);
  vec3 c = mix(sea, landCol, land);
  c *= mix(shade, mix(shade,1.0,.5), a*land);            // paint holds its own light
  c += spec*a*(.10+.38*L+wet*.55)*vec3(1.,.95,.84);
  c += (pig*1.1 + vec3(1.,.72,.30)*.42)*front*a;       // bright running edge
  c += glow.rgb*mix(.62,.26,a)*(.35+1.15*L+uBright*.6);  // light spilling onto sea and neighbours
  float rim = 1.0-max(N.z,0.);
  c += vec3(.16,.42,.40)*pow(rim,3.2)*.55*(1.0-uMorph);
  c *= mix(1.0-.35*pow(rim,6.0), 1.0, uMorph);
  float edge = mix(smoothstep(0.,.045,N.z), 1.0, uMorph);
  outColor = vec4(c*edge, edge);
}`;

export const HALO_VERT = `${HEAD}
layout(location=0) in vec2 aRel; out vec2 vP;
void main(){ vP=aRel; gl_Position=vec4(aRel,.999,1.); }`;

// Lamp-light behind the globe.
export const HALO_FRAG = `${HEAD}
in vec2 vP; uniform vec2 uOffset, uScale; uniform float uMorph, uLit; out vec4 o;
void main(){
  float d = length((vP-uOffset)/uScale);
  float h = exp(-max(d-1.0,0.0)*5.5)*step(1.0,d)*.34 + exp(-max(d-.9,0.0)*1.7)*.12;
  vec3 c = mix(vec3(.10,.34,.34), vec3(.95,.58,.16), .10+.35*uLit);
  o = vec4(c*h*(1.0-uMorph), 1.0);
}`;
