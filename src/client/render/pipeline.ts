import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { AOPass } from './ao.ts';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { settings as S } from '../settings.ts';

const EXPOSURE = 0.78;
/** Tom, cor e nitidez em uma passada só. */
const FINAL = {
  name: 'Final',
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: EXPOSURE }, px: { value: new THREE.Vector2() }, adj: { value: new THREE.Vector4(1, 1, 1, 0) } },
  vertexShader: 'precision highp float;uniform mat4 modelViewMatrix,projectionMatrix;attribute vec3 position;attribute vec2 uv;varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `precision highp float;uniform sampler2D tDiffuse;uniform vec2 px;uniform vec4 adj;varying vec2 v;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    vec3 at(vec2 o){return sRGBTransferOETF(vec4(ACESFilmicToneMapping(texture2D(tDiffuse,v+o*px).rgb),1.)).rgb;}
    void main(){vec3 c=at(vec2(0.));
      if(adj.w>0.){vec3 a=at(vec2(1,0)),b=at(vec2(-1,0)),d=at(vec2(0,1)),e=at(vec2(0,-1));vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));c=clamp(c+(c*4.-a-b-d-e)*adj.w,lo-.04,hi+.04);}
      c=pow(max(c,0.),vec3(1./adj.x));c=(c-.5)*adj.y+.5;c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,adj.z);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`,
};

/** Monta a cadeia de passadas a partir dos ajustes de vídeo e desenha mundo e arma. */
export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  private comp!: EffectComposer; private world!: RenderPass; private vm!: RenderPass; private ao: AOPass | null = null; private final!: ShaderPass; private bloom: UnrealBloomPass | null = null;
  private none = new THREE.Scene(); private noCam = new THREE.PerspectiveCamera();
  constructor(rd: THREE.WebGLRenderer) { this.renderer = rd; rd.toneMapping = THREE.NoToneMapping; rd.shadowMap.type = THREE.PCFShadowMap; rd.info.autoReset = false; this.rebuild(); }

  /** Proporção da câmera; a imagem é esticada até a tela. */
  get aspect(): number { return S.aspect || innerWidth / innerHeight; }

  /** Chamar quando mudar resolução, serrilhado, oclusão ou bloom. */
  rebuild(): void {
    const rd = this.renderer, r = Math.max(0.25, (Math.min(devicePixelRatio, 1.5) * S.scale) / 100); rd.setPixelRatio(r); rd.setSize(Math.min(innerWidth, innerHeight * this.aspect), innerHeight, false);
    // mira, marca de acerto e lunetas esticam junto com a imagem, como no CS:GO
    document.documentElement.style.setProperty('--st', String(innerWidth / innerHeight / this.aspect));
    if (this.comp) { this.comp.passes.forEach((p) => p.dispose()); this.comp.dispose(); }
    const w = rd.domElement.width, h = rd.domElement.height, ms = S.aa.startsWith('msaa') ? Math.min(+S.aa.slice(4), rd.capabilities.maxSamples) : 0;
    this.comp = new EffectComposer(rd, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: ms, depthTexture: S.ao ? new THREE.DepthTexture(w, h) : null })); this.comp.setPixelRatio(1); this.comp.setSize(w, h);
    this.world = new RenderPass(this.none, this.noCam); this.comp.addPass(this.world);
    this.ao = null; this.bloom = null;
    if (S.ao) { this.ao = new AOPass(w, h); this.comp.addPass(this.ao); }
    this.vm = new RenderPass(this.none, this.noCam); this.vm.clear = false; this.vm.clearDepth = true; this.comp.addPass(this.vm);
    if (S.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.16, 0.5, 1.4); this.comp.addPass(this.bloom); }
    this.final = new ShaderPass(new THREE.RawShaderMaterial(FINAL)); this.final.uniforms.px.value.set(1 / w, 1 / h); this.comp.addPass(this.final);
    if (S.aa === 'fxaa') { const p = new ShaderPass(FXAAShader); p.uniforms.resolution.value.set(1 / w, 1 / h); this.comp.addPass(p); } else if (S.aa === 'smaa') this.comp.addPass(new SMAAPass());
    this.grade();
  }
  grade(): void { this.final.uniforms.adj.value.set(S.bright / 100, S.contrast / 100, S.satur / 100, (S.sharp / 100) * 0.3); }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, vm?: { scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null): void {
    this.renderer.info.reset(); this.renderer.shadowMap.enabled = S.shadow > 0; this.world.scene = scene; this.world.camera = cam; if (this.ao) this.ao.camera = cam;
    this.vm.enabled = !!vm; if (vm) { this.vm.scene = vm.scene; this.vm.camera = vm.cam; } this.comp.render();
  }
}
