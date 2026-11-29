import type { ShaderId } from '../model/types'

/**
 * Hand-written fragment shaders (GLSL ES 1.00, so they run on WebGL 1 everywhere).
 * Every shader reads the same built-ins:
 *   u_res      canvas size in device px
 *   u_time     seconds (frozen under reduced motion)
 *   u_hover    the button's --bm-shader value, animated by the state's own spring
 *   u_pointer  pointer position in 0..1, y down
 *   u_radius   corner radius in device px
 * and declares its own parameters as u_<id>. The inspector builds its controls from PARAMS.
 */

export interface ShaderParam {
  id: string
  label: string
  kind: 'color' | 'number'
  min?: number
  max?: number
  step?: number
  value: number | string
}

export interface ShaderDef {
  id: ShaderId
  name: string
  /** The colour parameter that stands for the shader before WebGL draws (and for contrast). */
  bg?: string
  params: ShaderParam[]
  frag: string
}

const HEAD = `precision highp float;
uniform vec2 u_res;uniform float u_time;uniform float u_hover;uniform vec2 u_pointer;uniform float u_radius;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+17.1;a*=.5;}return v;}
vec2 uv0(){return vec2(gl_FragCoord.x/u_res.x,1.-gl_FragCoord.y/u_res.y);}
float aspect(){return u_res.x/u_res.y;}
`

const c = (id: string, label: string, value: string): ShaderParam => ({ id, label, kind: 'color', value })
const n = (id: string, label: string, value: number, min: number, max: number, step = 0.01): ShaderParam => ({
  id,
  label,
  kind: 'number',
  value,
  min,
  max,
  step,
})

export const SHADERS: ShaderDef[] = [
  {
    id: 'mesh',
    name: 'Mesh gradient',
    params: [
      c('c0', 'Colour 1', '#ff6a3d'),
      c('c1', 'Colour 2', '#ffd1a8'),
      c('c2', 'Colour 3', '#6b4bd6'),
      c('c3', 'Colour 4', '#1a1b2e'),
      n('speed', 'Speed', 0.35, 0, 2),
      n('warp', 'Warp', 0.5, 0, 1),
    ],
    frag: `uniform vec3 u_c0,u_c1,u_c2,u_c3;uniform float u_speed,u_warp;
void main(){vec2 uv=uv0();float a=aspect();float t=u_time*u_speed*(1.+u_hover*1.6);
vec2 q=vec2(uv.x*a,uv.y);q+=u_warp*.35*vec2(fbm(q*1.7+t*.4)-.5,fbm(q*1.7-t*.3+9.)-.5);
vec2 m=vec2(u_pointer.x*a,u_pointer.y);
vec2 p0=vec2(a*(.15+.12*sin(t*.9)),.2+.18*cos(t*.7));
vec2 p1=vec2(a*(.85+.1*cos(t*.8)),.25+.2*sin(t*1.1));
vec2 p2=vec2(a*(.3+.15*cos(t*.6)),.9+.1*sin(t*.9));
vec2 p3=mix(vec2(a*(.75+.12*sin(t*.5)),.85+.12*cos(t*.7)),m,u_hover*.55);
float w0=1./pow(distance(q,p0)+.08,2.4),w1=1./pow(distance(q,p1)+.08,2.4),w2=1./pow(distance(q,p2)+.08,2.4),w3=1./pow(distance(q,p3)+.08,2.4);
vec3 col=(u_c0*w0+u_c1*w1+u_c2*w2+u_c3*w3)/(w0+w1+w2+w3);
col+=(hash(gl_FragCoord.xy+fract(u_time))-.5)/255.;gl_FragColor=vec4(col,1.);}`,
  },
  {
    id: 'dither',
    name: 'Dither',
    params: [
      c('c0', 'Ink', '#111214'),
      c('c1', 'Light', '#e8e4da'),
      n('pixel', 'Pixel size', 2, 1, 6, 1),
      n('scale', 'Scale', 1.6, 0.3, 4),
      n('speed', 'Speed', 0.4, 0, 2),
      n('bias', 'Light amount', 0.5, 0, 1),
    ],
    frag: `uniform vec3 u_c0,u_c1;uniform float u_pixel,u_scale,u_speed,u_bias;
float b2(vec2 a){a=floor(a);return fract(dot(a,vec2(.5,a.y*.75)));}
float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
float b8(vec2 a){return b4(.5*a)*.25+b2(a);}
void main(){float px=max(1.,u_pixel)*max(1.,u_res.y/48.);vec2 cell=floor(gl_FragCoord.xy/px)*px;
vec2 uv=vec2(cell.x/u_res.x,1.-cell.y/u_res.y);float a=aspect();vec2 q=vec2(uv.x*a,uv.y)*u_scale;
float t=u_time*u_speed;float f=fbm(q+vec2(t,-t*.6));
float lum=mix(f,uv.x,.35)+(u_bias-.5)*.8;
float d=distance(vec2(uv.x*a,uv.y),vec2(u_pointer.x*a,u_pointer.y));lum+=u_hover*.55*exp(-d*d*6.);
lum+=u_hover*.08;float th=b8(gl_FragCoord.xy/px);
gl_FragColor=vec4(mix(u_c0,u_c1,step(th,clamp(lum,0.,1.))),1.);}`,
  },
  {
    id: 'halftone',
    name: 'Halftone',
    bg: 'c1',
    params: [
      c('c0', 'Ink', '#1f3df0'),
      c('c1', 'Paper', '#f4efe4'),
      n('cells', 'Dots across height', 7, 3, 16, 1),
      n('angle', 'Angle', 0.6, 0, 1.57),
      n('speed', 'Speed', 0.3, 0, 2),
    ],
    frag: `uniform vec3 u_c0,u_c1;uniform float u_cells,u_angle,u_speed;
void main(){vec2 uv=uv0();float a=aspect();vec2 q=vec2(uv.x*a,uv.y);
float s=sin(u_angle),co=cos(u_angle);mat2 R=mat2(co,-s,s,co);vec2 g=R*q*u_cells;
vec2 id=floor(g),f=fract(g)-.5;vec2 cq=R*((id+.5)/u_cells);
float t=u_time*u_speed;float lum=.35+.5*fbm(cq*1.4+vec2(t,t*.5))-.25*uv.y;
float d=distance(cq,vec2(u_pointer.x*a,u_pointer.y));lum+=u_hover*.7*exp(-d*d*3.);
float r=sqrt(clamp(lum,0.,1.))*.62;float aa=1.5*u_cells/u_res.y;
float dot1=1.-smoothstep(r-aa,r+aa,length(f));gl_FragColor=vec4(mix(u_c1,u_c0,dot1),1.);}`,
  },
  {
    id: 'grain',
    name: 'Grain',
    params: [
      c('c0', 'From', '#2b2d33'),
      c('c1', 'To', '#0d0e10'),
      n('amount', 'Grain', 0.22, 0, 0.6),
      n('angle', 'Angle', 1.2, 0, 6.28),
      n('sweep', 'Light sweep', 0.5, 0, 1),
    ],
    frag: `uniform vec3 u_c0,u_c1;uniform float u_amount,u_angle,u_sweep;
void main(){vec2 uv=uv0();vec2 dir=vec2(cos(u_angle),sin(u_angle));float g=clamp(dot(uv-.5,dir)+.5,0.,1.);
vec3 col=mix(u_c0,u_c1,g);float a=aspect();
float d=distance(vec2(uv.x*a,uv.y),vec2(u_pointer.x*a,u_pointer.y));col+=u_sweep*u_hover*.22*exp(-d*d*2.5);
float n=hash(floor(gl_FragCoord.xy)+floor(u_time*24.)*7.13)-.5;col+=n*u_amount*(1.+u_hover*.5);
gl_FragColor=vec4(col,1.);}`,
  },
  {
    id: 'metal',
    name: 'Liquid metal',
    bg: 'c1',
    params: [
      c('c0', 'Shadow', '#1b1c1f'),
      c('c1', 'Light', '#f5f6f8'),
      c('c2', 'Tint', '#9fb4d6'),
      n('bands', 'Bands', 1.6, 0.5, 4),
      n('flow', 'Flow', 0.45, 0, 2),
      n('chroma', 'Dispersion', 0.35, 0, 1),
    ],
    frag: `uniform vec3 u_c0,u_c1,u_c2;uniform float u_bands,u_flow,u_chroma;
vec3 ramp(float v){float x=fract(v);
vec3 c=mix(u_c1,mix(u_c1,u_c2,.55),smoothstep(.0,.3,x));
c=mix(c,u_c0,smoothstep(.34,.47,x));c=mix(c,u_c0*.55,smoothstep(.47,.52,x));
c=mix(c,mix(u_c1,u_c2,.3)*.92,smoothstep(.53,.7,x));c=mix(c,u_c1,smoothstep(.82,1.,x));return c;}
void main(){vec2 uv=uv0();float a=aspect();vec2 q=vec2(uv.x*a,uv.y);float t=u_time*u_flow*(1.+u_hover*1.4);
vec2 w=vec2(fbm(q*.8+vec2(t*.22,0.)),fbm(q*.8+vec2(5.2,-t*.18)));
vec2 m=vec2(u_pointer.x*a,u_pointer.y);float pull=u_hover*.22*exp(-dot(q-m,q-m)*3.);
float v=uv.y*.85+(w.x-.5)*.75+sin(q.x*1.4+t*.7+w.y*4.)*.07+pull;v*=u_bands*.62;v+=.18;
float k=u_chroma*.03;vec3 col=vec3(ramp(v-k).r,ramp(v).g,ramp(v+k).b);
float spec=pow(max(0.,1.-abs(fract(v)-.31)*14.),3.)*.55;col+=spec;
float edge=smoothstep(0.,.22,uv.y)*smoothstep(1.,.74,uv.y);col*=.8+.2*edge;
col+=(hash(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(col,1.);}`,
  },
  {
    id: 'aurora',
    name: 'Aurora',
    params: [
      c('c0', 'Night', '#06080d'),
      c('c1', 'Green', '#3dffb0'),
      c('c2', 'Violet', '#8a5cff'),
      n('speed', 'Speed', 0.4, 0, 2),
      n('height', 'Height', 0.55, 0.1, 1),
      n('glow', 'Glow', 0.8, 0, 1.5),
    ],
    frag: `uniform vec3 u_c0,u_c1,u_c2;uniform float u_speed,u_height,u_glow;
void main(){vec2 uv=uv0();float a=aspect();float t=u_time*u_speed;vec3 col=u_c0;
for(int i=0;i<3;i++){float fi=float(i);
float y=u_height+.18*sin(uv.x*a*(1.3+fi*.7)+t*(1.+fi*.4)+fi*2.)+.12*(fbm(vec2(uv.x*a*2.+t,fi*3.))-.5);
float d=uv.y-y;float band=exp(-max(d,0.)*9.)*exp(-max(-d,0.)*2.2)*(.6+.4*fbm(vec2(uv.x*a*2.2,t*1.2+fi)));
col+=mix(u_c1,u_c2,fi/2.)*band*u_glow*(.6+u_hover*.7)*(1.-fi*.18);}
gl_FragColor=vec4(col,1.);}`,
  },
  {
    id: 'lens',
    name: 'Glass lens',
    params: [
      c('c0', 'Deep', '#0f1b3d'),
      c('c1', 'Light', '#cfe1ff'),
      c('c2', 'Accent', '#ff7a45'),
      n('refract', 'Refraction', 0.6, 0, 1),
      n('chroma', 'Dispersion', 0.5, 0, 1),
      n('speed', 'Speed', 0.25, 0, 2),
    ],
    frag: `uniform vec3 u_c0,u_c1,u_c2;uniform float u_refract,u_chroma,u_speed;
float sdBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec3 env(vec2 p,float t){float s=sin(p.y*5.+p.x*1.5+t)*.5+.5;float bands=smoothstep(.35,.65,fract(p.x*.9+p.y*.6+t*.15));
vec3 c=mix(u_c0,u_c1,s*.7+bands*.3);return mix(c,u_c2,smoothstep(.55,.95,fbm(p*1.5+t*.2))*.65);}
void main(){vec2 px=vec2(gl_FragCoord.x,u_res.y-gl_FragCoord.y);vec2 half_=u_res*.5;vec2 p=px-half_;
float r=min(u_radius,half_.y);float d=sdBox(p,half_,r);float edge=clamp(-d/(u_res.y*.5),0.,1.);
float bend=pow(1.-edge,3.)*u_refract*(1.+u_hover*.6);vec2 n=normalize(p+1e-4)*bend*.22;
vec2 uv=px/u_res.y;float t=u_time*u_speed;float k=u_chroma*.06*(.3+bend);
vec3 col=vec3(env(uv-n*(1.+k),t).r,env(uv-n,t).g,env(uv-n*(1.-k),t).b);
vec2 m=vec2(u_pointer.x*u_res.x,u_pointer.y*u_res.y)/u_res.y;float spec=exp(-dot(uv-m,uv-m)*18.)*(.25+u_hover*.5);
col+=spec;col+=pow(1.-edge,8.)*.35;gl_FragColor=vec4(col,1.);}`,
  },
]

export const shaderById = (id: ShaderId): ShaderDef => SHADERS.find((s) => s.id === id) ?? SHADERS[0]!

export const fragmentSource = (id: ShaderId): string => HEAD + shaderById(id).frag

export function defaultParams(id: ShaderId): Record<string, number | string> {
  return Object.fromEntries(shaderById(id).params.map((p) => [p.id, p.value]))
}

/** The colour a shader button shows before WebGL starts, or without it. */
export function fallbackColor(id: ShaderId, params: Record<string, number | string>): string {
  const def = shaderById(id)
  const first = def.params.find((p) => (def.bg ? p.id === def.bg : p.kind === 'color'))
  return String(params[first?.id ?? 'c0'] ?? first?.value ?? '#111214')
}
