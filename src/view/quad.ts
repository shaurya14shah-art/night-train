import { Mesh, MeshGeometry, Shader, type TextureSource } from 'pixi.js';

type U = { value: unknown; type: string };
const VERT = `#version 300 es
precision highp float;
in vec2 aPosition; in vec2 aUV; out vec2 vUV;
uniform mat3 uProjectionMatrix; uniform mat3 uWorldTransformMatrix; uniform mat3 uTransformMatrix;
void main(){ vUV = aUV; gl_Position = vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.); }`;

const LIB = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 finalColor; uniform vec2 uSize;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+17.; a*=.5; } return s/.9375; }
float bayer(vec2 p){ ivec2 i=ivec2(p)&7; int x=i.x^i.y, y=i.y, v=0;
  for(int b=0;b<3;b++){ v=(v<<2)|(((x>>b)&1)<<1)|((y>>b)&1); } return (float(v)+.5)/64.; }
vec3 quant(vec3 c,vec2 p,float n){ return floor(c*n+bayer(p))/n; }
`;

/** A rectangle of art pixels with its own fragment shader. `px` in GLSL is the art pixel, y down. */
export class Quad {
  mesh: Mesh<MeshGeometry, Shader>;
  u: Record<string, any>;
  constructor(public w: number, public h: number, frag: string, uniforms: Record<string, U>, textures: Record<string, TextureSource> = {}) {
    const shader = Shader.from({
      gl: { vertex: VERT, fragment: LIB + frag },
      resources: { uni: { uSize: { value: new Float32Array([w, h]), type: 'vec2<f32>' }, ...uniforms } as any, ...textures },
    });
    this.mesh = new Mesh({
      geometry: new MeshGeometry({
        positions: new Float32Array([0, 0, w, 0, w, h, 0, h]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
      }),
      shader,
    });
    this.u = (shader.resources.uni as any).uniforms;
  }
}
export const f = (value = 0): U => ({ value, type: 'f32' });
export const v2 = (): U => ({ value: new Float32Array(2), type: 'vec2<f32>' });
export const v3 = (c: ArrayLike<number> = [0, 0, 0]): U => ({ value: new Float32Array(c), type: 'vec3<f32>' });
