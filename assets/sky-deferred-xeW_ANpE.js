import{C,c as F,aL as G,U as f,aI as R,x as T,aN as w,aO as B,E as u,w as m,h as p,aP as j,az as O,aQ as y,aR as g,y as x,B as V,H as W,aD as H}from"./three-Cpo_fhu1.js";const k=[7234136,8022620,6051408,8613983];function N(s){const t=new G(s,0),n=t.attributes.position;for(let o=0;o<n.count;o++){const e=.7+Math.random()*.6;n.setXYZ(o,n.getX(o)*e,n.getY(o)*e,n.getZ(o)*e)}return t.computeVertexNormals(),t}function ut(s,t,n,o){const e=s.attributes.position,a=new Float32Array(e.count*3),r=new C(t),i=new C(n);for(let l=0;l<e.count;l++)(Math.random()<o?i:r).toArray(a,l*3);s.setAttribute("color",new F(a,3))}function _(s,t,n,o){return o.set(s*Math.sin(n)*Math.cos(t),s*Math.cos(n),s*Math.sin(n)*Math.sin(t))}const $=48,X=34,Y=Math.PI*1.15,Q=`
  uniform float time;
  uniform float motion;            // 0 = frozen (reduced motion), 1 = full
  varying vec2  vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    // gentle horizontal wave that grows toward the top edge → classic curtain sway
    float sway = sin(uv.x * 9.0 + time * 0.8) * 1.6
               + sin(uv.x * 4.0 - time * 0.5) * 2.4;
    float k = uv.y * motion;
    vec3 outward = normalize(vec3(p.x, 0.0, p.z));
    p += outward * sway * k;
    p.y += sin(uv.x * 6.0 + time * 0.6) * 2.0 * k;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`,Z=`
  uniform float time;
  uniform float motion;
  uniform float gain;
  varying vec2  vUv;
  void main() {
    // vertical gradient: teal/green at the base → purple → fade out at the top
    vec3 green  = vec3(0.30, 0.85, 0.55);
    vec3 purple = vec3(0.55, 0.30, 0.95);
    vec3 col = mix(green, purple, smoothstep(0.0, 1.0, vUv.y));

    // vertical curtains scrolling sideways
    float curtains = 0.6 + 0.4 * sin(vUv.x * 24.0 + time * motion * 1.5)
                         * sin(vUv.x * 10.0 - time * motion * 0.7);

    // fade top & bottom edges, plus the arc ends
    float vFade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float xFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));

    float a = vFade * xFade * curtains * 0.2 * gain;
    gl_FragColor = vec4(col, a);
  }
`;class q{constructor({radius:t=$,height:n=X,arc:o=Y,lift:e=14,gain:a=1}={}){this.group=new f,this._mat=new R({uniforms:{time:{value:Math.random()*100},motion:{value:1},gain:{value:a}},vertexShader:Q,fragmentShader:Z,transparent:!0,depthWrite:!1,blending:w,side:T});const r=new B(t,t,n,96,12,!0,-o/2,o),i=new u(r,this._mat);i.position.y=e,this.group.add(i)}get gain(){return this._mat.uniforms.gain.value}set gain(t){this._mat.uniforms.gain.value=t}update(t,n,o=!1){this._mat.uniforms.motion.value=o?0:1,o||(this._mat.uniforms.time.value=n)}}const dt=Object.freeze(Object.defineProperty({__proto__:null,Aurora:q},Symbol.toStringTag,{value:"Module"})),K=11,P=70,I=110;function D(s){const t=P+Math.random()*(I-P);return _(t,Math.random()*Math.PI*2,Math.acos(2*Math.random()-1),s)}class J{constructor(){this.group=new f,this._rocks=[];for(let t=0;t<K;t++){const n=.7+Math.random()*1.4,o=new u(N(n),new m({color:k[t%k.length],flatShading:!0,roughness:1,metalness:0,emissive:657934,emissiveIntensity:.5}));o.castShadow=o.receiveShadow=!1,D(o.position),this._rocks.push({mesh:o,vel:new p((Math.random()-.5)*2.4,(Math.random()-.5)*1.2,(Math.random()-.5)*2.4),spin:new p((Math.random()-.5)*.5,(Math.random()-.5)*.5,(Math.random()-.5)*.5)}),this.group.add(o)}}update(t,n,o=!1){if(!o)for(const e of this._rocks){const a=e.mesh.position;a.addScaledVector(e.vel,t),e.mesh.rotation.x+=e.spin.x*t,e.mesh.rotation.y+=e.spin.y*t,e.mesh.rotation.z+=e.spin.z*t,a.lengthSq()>I*I*1.6&&D(a).multiplyScalar(-1).clampLength(P,I)}}}const pt=Object.freeze(Object.defineProperty({__proto__:null,Asteroids:J},Symbol.toStringTag,{value:"Module"})),tt=80,z=["ufo","ufo","rocket","satellite"];function et(){const s=new f,t=c=>new m({color:c,flatShading:!0,roughness:.5,metalness:.4}),n=new u(new g(2.6,1,18),t(10135224));n.rotation.x=Math.PI,n.position.y=-.3;const o=new u(new g(2.2,.7,18),t(12174290));o.position.y=.2;const e=new u(new y(1.1,16,12,0,Math.PI*2,0,Math.PI/2),new m({color:9430015,transparent:!0,opacity:.55,flatShading:!0,emissive:2780808,emissiveIntensity:.5}));e.position.y=.45,s.add(n,o,e);const a=[],r=new y(.22,8,8),i=8;for(let c=0;c<i;c++){const h=c/i*Math.PI*2,d=new u(r,new x({color:16769126,transparent:!0,opacity:1,blending:w,depthWrite:!1}));d.position.set(Math.cos(h)*2.5,-.15,Math.sin(h)*2.5),s.add(d),a.push(d)}const l=new u(new g(2.4,7,18,1,!0),new x({color:10413823,transparent:!0,opacity:.12,side:T,depthWrite:!1,blending:w}));return l.position.y=-4,l.rotation.x=Math.PI,s.add(l),s.userData.tick=c=>{for(let h=0;h<a.length;h++)a[h].material.opacity=.25+.75*(.5+.5*Math.sin(c*6-h*.9));l.material.opacity=.09+.06*(.5+.5*Math.sin(c*2.5))},s.userData.flat=!0,s}function at(){const s=new f,t=new f;t.rotation.x=Math.PI/2,s.add(t);const n=new u(new B(.55,.7,3.2,14),new m({color:15921909,flatShading:!0,roughness:.6})),o=new u(new g(.55,1.3,14),new m({color:15224890,flatShading:!0,roughness:.6}));o.position.y=2.25,t.add(n,o);const e=new m({color:15224890,flatShading:!0,roughness:.6});for(let r=0;r<3;r++){const i=new u(new g(.5,1.2,4),e),l=r/3*Math.PI*2;i.position.set(Math.cos(l)*.7,-1.4,Math.sin(l)*.7),i.rotation.y=-l,t.add(i)}const a=new u(new g(.45,1.6,12),new x({color:16757322,transparent:!0,opacity:.9,blending:w,depthWrite:!1}));return a.rotation.x=Math.PI,a.position.y=-2.4,t.add(a),s.userData.tick=r=>{const i=.7+.3*Math.sin(r*30);a.scale.set(.8+.4*Math.random(),i+.4*Math.random(),.8+.4*Math.random()),a.material.opacity=.7+.3*Math.random()},s.userData.flat=!1,s}function nt(){const s=new f,t=new u(new O(1.1,1.1,1.6),new m({color:13217914,flatShading:!0,roughness:.7,metalness:.3}));s.add(t);const n=new m({color:2908078,flatShading:!0,roughness:.4,metalness:.5,emissive:662074,emissiveIntensity:.4});for(const e of[-1,1]){const a=new u(new O(2.6,.06,1.2),n);a.position.x=e*2,s.add(a)}const o=new u(new y(.5,12,8,0,Math.PI*2,0,Math.PI/2),new m({color:15263980,flatShading:!0,roughness:.5}));return o.position.set(0,.7,.4),s.add(o),s.userData.tumble=new p(.2,.35,.1),s.userData.tick=null,s.userData.flat=!0,s}const ot={ufo:et,rocket:at,satellite:nt},U=new p;class st{constructor(){this.group=new f,this._active=[],this._nextSpawn=2+Math.random()*4}_spawn(){const t=z[Math.random()*z.length|0],n=ot[t](),o=t==="ufo"?1:t==="rocket"?.9:.8;n.scale.setScalar(o);const e=tt*(.8+Math.random()*.5),a=.5+Math.random()*.7,r=Math.random()*Math.PI*2,i=r+(Math.PI*.6+Math.random()*Math.PI*.7)*(Math.random()<.5?1:-1),l=_(e,r,a,new p),c=_(e,i,a,new p),h=l.clone().add(c).multiplyScalar(.5).multiplyScalar(1.25);h.y+=20+Math.random()*25;const d=new j(l,h,c);this.group.add(n),this._active.push({craft:n,curve:d,type:t,age:0,life:10+Math.random()*8,bob:Math.random()*Math.PI*2})}update(t,n,o=!1){if(!o){this._nextSpawn-=t,this._nextSpawn<=0&&(this._spawn(),this._nextSpawn=7+Math.random()*10);for(let e=this._active.length-1;e>=0;e--){const a=this._active[e];a.age+=t;const r=a.age/a.life;if(r>=1){this._dispose(a),this._active.splice(e,1);continue}const i=a.craft.userData;a.curve.getPoint(r,a.craft.position),i.flat?(a.craft.position.y+=Math.sin(n*1.5+a.bob)*.8,a.craft.rotation.z=Math.sin(n*.8+a.bob)*.15,a.craft.rotation.y+=t*.4,i.tumble&&(a.craft.rotation.x+=i.tumble.x*t,a.craft.rotation.y+=i.tumble.y*t,a.craft.rotation.z+=i.tumble.z*t)):(a.curve.getPoint(Math.min(1,r+.01),U),a.craft.lookAt(U));const l=Math.min(1,r/.08,(1-r)/.08);this._setOpacity(a.craft,l),i.tick&&i.tick(n,t)}}}_setOpacity(t,n){t.traverse(o=>{if(!o.isMesh)return;const e=o.material;e.transparent?(e.userData.baseOpacity===void 0&&(e.userData.baseOpacity=e.opacity),e.opacity=e.userData.baseOpacity*n):o.visible=n>.02})}_dispose(t){this.group.remove(t.craft),t.craft.traverse(n=>{n.isMesh&&(n.geometry.dispose(),n.material.dispose())})}}const mt=Object.freeze(Object.defineProperty({__proto__:null,Flyers:st},Symbol.toStringTag,{value:"Module"})),v=60,it=60,L=150,rt=`
  attribute float alpha;
  attribute float mixv;
  varying float vAlpha;
  varying float vMix;
  void main() {
    vAlpha = alpha; vMix = mixv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,ct=`
  varying float vAlpha;
  varying float vMix;
  void main() {
    vec3 head = vec3(1.0, 0.97, 0.85);   // warm white
    vec3 tail = vec3(0.45, 0.85, 1.0);   // cyan
    gl_FragColor = vec4(mix(head, tail, vMix), vAlpha);
  }
`,M=new p,A=new p;class lt{constructor(){this.group=new f,this._active=null,this._nextSpawn=15+Math.random()*20,this._tailMat=new R({vertexShader:rt,fragmentShader:ct,transparent:!0,depthWrite:!1,blending:w})}_spawn(){const t=.4+Math.random()*.5,n=Math.random()*Math.PI*2,o=n+(Math.PI*.7+Math.random()*Math.PI*.6)*(Math.random()<.5?1:-1),e=_(L,n,t,new p),a=_(L,o,t,new p),r=e.clone().add(a).multiplyScalar(.5);r.y+=30;const i=new j(e,r,a),l=new Float32Array(v*3),c=new Float32Array(v),h=new Float32Array(v);for(let S=0;S<v;S++)h[S]=S/(v-1);const d=new V;d.setAttribute("position",new F(l,3)),d.setAttribute("alpha",new F(c,1)),d.setAttribute("mixv",new F(h,1));const E=new W(d,this._tailMat),b=new f;b.add(new u(new y(1.1,12,12),new x({color:16776688,blending:w,depthWrite:!1,transparent:!0}))),b.add(new u(new y(3,16,16),new x({color:13625599,transparent:!0,opacity:.35,blending:w,depthWrite:!1,side:H}))),this.group.add(E,b),this._active={curve:i,line:E,geo:d,head:b,age:0,life:5.5}}update(t,n,o=!1){if(o)return;if(!this._active){this._nextSpawn-=t,this._nextSpawn<=0&&(this._spawn(),this._nextSpawn=35+Math.random()*35);return}const e=this._active;e.age+=t;const a=Math.min(1,e.age/e.life);e.curve.getPoint(a,M),e.curve.getTangent(a,A),e.head.position.copy(M);const r=Math.min(1,a/.12,(1-a)/.18),i=e.geo.attributes.position.array,l=e.geo.attributes.alpha.array;for(let c=0;c<v;c++){const h=c/(v-1),d=h*it;i[c*3]=M.x-A.x*d,i[c*3+1]=M.y-A.y*d,i[c*3+2]=M.z-A.z*d,l[c]=Math.pow(1-h,1.5)*r}e.geo.attributes.position.needsUpdate=!0,e.geo.attributes.alpha.needsUpdate=!0,e.head.scale.setScalar(r),a>=1&&(this.group.remove(e.line,e.head),e.geo.dispose(),e.head.traverse(c=>{c.isMesh&&(c.geometry.dispose(),c.material.dispose())}),this._active=null)}}const ft=Object.freeze(Object.defineProperty({__proto__:null,Comet:lt},Symbol.toStringTag,{value:"Module"}));export{q as A,ft as C,mt as F,k as R,dt as a,pt as b,N as l,ut as s};
