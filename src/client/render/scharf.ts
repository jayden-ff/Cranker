import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * Scharf hochrechnen: auf den kleinen Stufen wird die Szene mit weniger Punkten gezeichnet. Statt sie vom Browser weich
 * aufziehen zu lassen, rechnet ein einziger Durchgang die Kanten sauber auf die volle Auflösung hoch.
 *
 * Der Filter ist Snapdragon Game Super Resolution 1 (https://github.com/SnapdragonGameStudios/snapdragon-gsr),
 * Copyright (c) 2025, Qualcomm Innovation Center, Inc. All rights reserved. SPDX-License-Identifier: BSD-3-Clause
 * Hier auf den Modus für fertige Farben gekürzt und ohne textureGather, das es in WebGL 2 nicht gibt, der Lizenztext steht in public/lizenzen.txt.
 */
export class Sharp {
  /** Wird wie die Zeichenfläche behandelt (fertige Farben statt linearem Licht), dann gelten dieselben Shader */
  readonly target: THREE.WebGLRenderTarget; private quad: FullScreenQuad; private mat: THREE.ShaderMaterial;
  constructor() {
    this.target = Object.assign(new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', generateMipmaps: false, samples: 4 }), { isXRRenderTarget: true });
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: this.target.texture }, size: { value: new THREE.Vector4() } },
      vertexShader: 'varying highp vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision mediump float; varying highp vec2 vUv; uniform mediump sampler2D t; uniform highp vec4 size;
        vec2 weight(float dx,float dy,float c,float s){ float x=(dx*dx+dy*dy)*.55+clamp(abs(c)*s,0.,1.), a=x-4., b=x*a-a; a*=a; float w=b*a; return vec2(w,w*c); }
        void main(){
          vec3 col=textureLod(t,vUv,0.).rgb; highp vec2 im=vUv*size.zw+vec2(-.5,.5), ip=floor(im); vec2 pl=im-ip; ivec2 o=ivec2(ip), hi2=ivec2(size.zw)-1;
          #define G(x,y) texelFetch(t,clamp(o+ivec2(x,y),ivec2(0),hi2),0).g
          vec4 l=vec4(0.,G(0,0),G(0,-1),0.);
          if(abs(l.z-l.y)+abs(col.g-l.y)+abs(col.g-l.z)>14./255.){
            l.x=G(-1,0); l.w=G(-1,-1); vec4 r=vec4(G(1,0),G(2,0),G(2,-1),G(1,-1)), u=vec4(G(0,-2),G(1,-2),G(1,1),G(0,1));
            float m=(l.y+l.z+r.x+r.w)*.25; l-=m; r-=m; u-=m; float c=col.g-m, s=2.181818/max(1e-4,dot(abs(l)+abs(r)+abs(u),vec4(1.)));
            vec2 w=weight(pl.x,pl.y+1.,u.x,s)+weight(pl.x-1.,pl.y+1.,u.y,s)+weight(pl.x-1.,pl.y-2.,u.z,s)+weight(pl.x,pl.y-2.,u.w,s)
              +weight(pl.x+1.,pl.y-1.,l.x,s)+weight(pl.x,pl.y-1.,l.y,s)+weight(pl.x,pl.y,l.z,s)+weight(pl.x+1.,pl.y,l.w,s)
              +weight(pl.x-1.,pl.y-1.,r.x,s)+weight(pl.x-2.,pl.y-1.,r.y,s)+weight(pl.x-2.,pl.y,r.z,s)+weight(pl.x-1.,pl.y,r.w,s);
            float hi=max(max(l.y,l.z),max(r.x,r.w)), lo=min(min(l.y,l.z),min(r.x,r.w));
            col=clamp(col+clamp(clamp(2.*w.y/w.x,lo,hi)-c,-23./255.,23./255.),0.,1.);
          }
          gl_FragColor=vec4(col,1.); }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  size(w: number, h: number) { this.target.setSize(w, h); this.mat.uniforms.size.value.set(1 / w, 1 / h, w, h); }
  render(r: THREE.WebGLRenderer, s: THREE.Scene, cam: THREE.Camera) { r.setRenderTarget(this.target); r.render(s, cam); r.setRenderTarget(null); this.quad.render(r); }
  dispose() { this.target.dispose(); this.mat.dispose(); this.quad.dispose(); }
}
