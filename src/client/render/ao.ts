import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}';
const VIEW = 'uniform sampler2D depth;uniform mat4 inv;varying vec2 v;vec3 pos(vec2 u){vec4 p=inv*vec4(vec3(u,texture2D(depth,u).r)*2.-1.,1.);return p.xyz/p.w;}';

/** Oclusão de contato em espaço de tela: calcula em meia resolução e desfoca sem vazar pelas bordas. */
export class AOPass extends Pass {
  camera = new THREE.PerspectiveCamera();
  private half: THREE.WebGLRenderTarget;
  private q = new FullScreenQuad();
  private calc = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { depth: { value: null }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, f: { value: 1 } }, vertexShader: VS,
    fragmentShader: `${VIEW}uniform vec2 px;uniform float f;
      void main(){if(texture2D(depth,v).r>=.99999){gl_FragColor=vec4(1.);return;}
        vec3 p=pos(v),l=p-pos(v-vec2(px.x,0.)),r=pos(v+vec2(px.x,0.))-p,d=p-pos(v-vec2(0.,px.y)),u=pos(v+vec2(0.,px.y))-p;
        vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(u.z)?d:u));
        float R=.55,s=min(R*f/-p.z,.18),o=0.,a=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.2832;
        for(int i=0;i<14;i++){float t=(float(i)+.5)/14.,g=a+float(i)*2.39996;vec2 q=v+vec2(cos(g)*px.x/px.y,sin(g))*s*sqrt(t);vec3 w=pos(q)-p;float k=dot(w,w);o+=max(0.,dot(w,n)/sqrt(k+1e-4)-.08)*max(0.,1.-k/(R*R));}
        gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.6,0.,1.)),1.);}`,
  });
  private mix = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { depth: { value: null }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, ao: { value: null }, col: { value: null } }, vertexShader: VS,
    fragmentShader: `${VIEW}uniform vec2 px;uniform sampler2D ao,col;
      void main(){float z=pos(v).z,s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 q=v+(vec2(x,y)+.5)*px;float k=1./(.02+abs(pos(q).z-z));s+=texture2D(ao,q).r*k;w+=k;}
        vec4 c=texture2D(col,v);gl_FragColor=vec4(c.rgb*mix(1.,s/w,smoothstep(-60.,-25.,z)),1.);}`,
  });
  constructor(w: number, h: number) { super(); this.half = new THREE.WebGLRenderTarget(w >> 1, h >> 1, { depthBuffer: false }); this.calc.uniforms.px.value.set(2 / w, 2 / h); this.mix.uniforms.px.value.set(2 / w, 2 / h); }
  override render(rd: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const a = this.calc.uniforms, b = this.mix.uniforms; a.depth.value = b.depth.value = read.depthTexture; a.inv.value = b.inv.value = this.camera.projectionMatrixInverse; a.f.value = this.camera.projectionMatrix.elements[5] / 2; b.ao.value = this.half.texture; b.col.value = read.texture;
    this.q.material = this.calc; rd.setRenderTarget(this.half); this.q.render(rd); this.q.material = this.mix; rd.setRenderTarget(this.renderToScreen ? null : write); this.q.render(rd);
  }
  override dispose(): void { this.half.dispose(); this.calc.dispose(); this.mix.dispose(); this.q.dispose(); }
}
