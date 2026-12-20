import{C,B as F,aG as V,U as f,E as d,v as m,g as p,aH as B,aI as k,aJ as y,aK as G,aL as g,x,aM as w,w as j,aN as H,z as W,H as N,aC as $}from"./three-C39h5cmw.js";const O=[7234136,8022620,6051408,8613983];function X(s){const t=new V(s,0),o=t.attributes.position;for(let n=0;n<o.count;n++){const e=.7+Math.random()*.6;o.setXYZ(n,o.getX(n)*e,o.getY(n)*e,o.getZ(n)*e)}return t.computeVertexNormals(),t}function dt(s,t,o,n){const e=s.attributes.position,a=new Float32Array(e.count*3),c=new C(t),i=new C(o);for(let l=0;l<e.count;l++)(Math.random()<n?i:c).toArray(a,l*3);s.setAttribute("color",new F(a,3))}function _(s,t,o,n){return n.set(s*Math.sin(o)*Math.cos(t),s*Math.cos(o),s*Math.sin(o)*Math.sin(t))}const Y=11,P=70,I=110;function z(s){const t=P+Math.random()*(I-P);return _(t,Math.random()*Math.PI*2,Math.acos(2*Math.random()-1),s)}class K{constructor(){this.group=new f,this._rocks=[];for(let t=0;t<Y;t++){const o=.7+Math.random()*1.4,n=new d(X(o),new m({color:O[t%O.length],flatShading:!0,roughness:1,metalness:0,emissive:657934,emissiveIntensity:.5}));n.castShadow=n.receiveShadow=!1,z(n.position),this._rocks.push({mesh:n,vel:new p((Math.random()-.5)*2.4,(Math.random()-.5)*1.2,(Math.random()-.5)*2.4),spin:new p((Math.random()-.5)*.5,(Math.random()-.5)*.5,(Math.random()-.5)*.5)}),this.group.add(n)}}update(t,o,n=!1){if(!n)for(const e of this._rocks){const a=e.mesh.position;a.addScaledVector(e.vel,t),e.mesh.rotation.x+=e.spin.x*t,e.mesh.rotation.y+=e.spin.y*t,e.mesh.rotation.z+=e.spin.z*t,a.lengthSq()>I*I*1.6&&z(a).multiplyScalar(-1).clampLength(P,I)}}}const ut=Object.freeze(Object.defineProperty({__proto__:null,Asteroids:K},Symbol.toStringTag,{value:"Module"})),Z=80,D=["ufo","ufo","rocket","satellite"];function q(){const s=new f,t=r=>new m({color:r,flatShading:!0,roughness:.5,metalness:.4}),o=new d(new g(2.6,1,18),t(10135224));o.rotation.x=Math.PI,o.position.y=-.3;const n=new d(new g(2.2,.7,18),t(12174290));n.position.y=.2;const e=new d(new y(1.1,16,12,0,Math.PI*2,0,Math.PI/2),new m({color:9430015,transparent:!0,opacity:.55,flatShading:!0,emissive:2780808,emissiveIntensity:.5}));e.position.y=.45,s.add(o,n,e);const a=[],c=new y(.22,8,8),i=8;for(let r=0;r<i;r++){const h=r/i*Math.PI*2,u=new d(c,new x({color:16769126,transparent:!0,opacity:1,blending:w,depthWrite:!1}));u.position.set(Math.cos(h)*2.5,-.15,Math.sin(h)*2.5),s.add(u),a.push(u)}const l=new d(new g(2.4,7,18,1,!0),new x({color:10413823,transparent:!0,opacity:.12,side:j,depthWrite:!1,blending:w}));return l.position.y=-4,l.rotation.x=Math.PI,s.add(l),s.userData.tick=r=>{for(let h=0;h<a.length;h++)a[h].material.opacity=.25+.75*(.5+.5*Math.sin(r*6-h*.9));l.material.opacity=.09+.06*(.5+.5*Math.sin(r*2.5))},s.userData.flat=!0,s}function J(){const s=new f,t=new f;t.rotation.x=Math.PI/2,s.add(t);const o=new d(new G(.55,.7,3.2,14),new m({color:15921909,flatShading:!0,roughness:.6})),n=new d(new g(.55,1.3,14),new m({color:15224890,flatShading:!0,roughness:.6}));n.position.y=2.25,t.add(o,n);const e=new m({color:15224890,flatShading:!0,roughness:.6});for(let c=0;c<3;c++){const i=new d(new g(.5,1.2,4),e),l=c/3*Math.PI*2;i.position.set(Math.cos(l)*.7,-1.4,Math.sin(l)*.7),i.rotation.y=-l,t.add(i)}const a=new d(new g(.45,1.6,12),new x({color:16757322,transparent:!0,opacity:.9,blending:w,depthWrite:!1}));return a.rotation.x=Math.PI,a.position.y=-2.4,t.add(a),s.userData.tick=c=>{const i=.7+.3*Math.sin(c*30);a.scale.set(.8+.4*Math.random(),i+.4*Math.random(),.8+.4*Math.random()),a.material.opacity=.7+.3*Math.random()},s.userData.flat=!1,s}function Q(){const s=new f,t=new d(new k(1.1,1.1,1.6),new m({color:13217914,flatShading:!0,roughness:.7,metalness:.3}));s.add(t);const o=new m({color:2908078,flatShading:!0,roughness:.4,metalness:.5,emissive:662074,emissiveIntensity:.4});for(const e of[-1,1]){const a=new d(new k(2.6,.06,1.2),o);a.position.x=e*2,s.add(a)}const n=new d(new y(.5,12,8,0,Math.PI*2,0,Math.PI/2),new m({color:15263980,flatShading:!0,roughness:.5}));return n.position.set(0,.7,.4),s.add(n),s.userData.tumble=new p(.2,.35,.1),s.userData.tick=null,s.userData.flat=!0,s}const tt={ufo:q,rocket:J,satellite:Q},U=new p;class et{constructor(){this.group=new f,this._active=[],this._nextSpawn=2+Math.random()*4}_spawn(){const t=D[Math.random()*D.length|0],o=tt[t](),n=t==="ufo"?1:t==="rocket"?.9:.8;o.scale.setScalar(n);const e=Z*(.8+Math.random()*.5),a=.5+Math.random()*.7,c=Math.random()*Math.PI*2,i=c+(Math.PI*.6+Math.random()*Math.PI*.7)*(Math.random()<.5?1:-1),l=_(e,c,a,new p),r=_(e,i,a,new p),h=l.clone().add(r).multiplyScalar(.5).multiplyScalar(1.25);h.y+=20+Math.random()*25;const u=new B(l,h,r);this.group.add(o),this._active.push({craft:o,curve:u,type:t,age:0,life:10+Math.random()*8,bob:Math.random()*Math.PI*2})}update(t,o,n=!1){if(!n){this._nextSpawn-=t,this._nextSpawn<=0&&(this._spawn(),this._nextSpawn=7+Math.random()*10);for(let e=this._active.length-1;e>=0;e--){const a=this._active[e];a.age+=t;const c=a.age/a.life;if(c>=1){this._dispose(a),this._active.splice(e,1);continue}const i=a.craft.userData;a.curve.getPoint(c,a.craft.position),i.flat?(a.craft.position.y+=Math.sin(o*1.5+a.bob)*.8,a.craft.rotation.z=Math.sin(o*.8+a.bob)*.15,a.craft.rotation.y+=t*.4,i.tumble&&(a.craft.rotation.x+=i.tumble.x*t,a.craft.rotation.y+=i.tumble.y*t,a.craft.rotation.z+=i.tumble.z*t)):(a.curve.getPoint(Math.min(1,c+.01),U),a.craft.lookAt(U));const l=Math.min(1,c/.08,(1-c)/.08);this._setOpacity(a.craft,l),i.tick&&i.tick(o,t)}}}_setOpacity(t,o){t.traverse(n=>{if(!n.isMesh)return;const e=n.material;e.transparent?(e.userData.baseOpacity===void 0&&(e.userData.baseOpacity=e.opacity),e.opacity=e.userData.baseOpacity*o):n.visible=o>.02})}_dispose(t){this.group.remove(t.craft),t.craft.traverse(o=>{o.isMesh&&(o.geometry.dispose(),o.material.dispose())})}}const pt=Object.freeze(Object.defineProperty({__proto__:null,Flyers:et},Symbol.toStringTag,{value:"Module"})),v=60,at=60,L=150,ot=`
  attribute float alpha;
  attribute float mixv;
  varying float vAlpha;
  varying float vMix;
  void main() {
    vAlpha = alpha; vMix = mixv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,nt=`
  varying float vAlpha;
  varying float vMix;
  void main() {
    vec3 head = vec3(1.0, 0.97, 0.85);   // warm white
    vec3 tail = vec3(0.45, 0.85, 1.0);   // cyan
    gl_FragColor = vec4(mix(head, tail, vMix), vAlpha);
  }
`,M=new p,A=new p;class st{constructor(){this.group=new f,this._active=null,this._nextSpawn=15+Math.random()*20,this._tailMat=new H({vertexShader:ot,fragmentShader:nt,transparent:!0,depthWrite:!1,blending:w})}_spawn(){const t=.4+Math.random()*.5,o=Math.random()*Math.PI*2,n=o+(Math.PI*.7+Math.random()*Math.PI*.6)*(Math.random()<.5?1:-1),e=_(L,o,t,new p),a=_(L,n,t,new p),c=e.clone().add(a).multiplyScalar(.5);c.y+=30;const i=new B(e,c,a),l=new Float32Array(v*3),r=new Float32Array(v),h=new Float32Array(v);for(let S=0;S<v;S++)h[S]=S/(v-1);const u=new W;u.setAttribute("position",new F(l,3)),u.setAttribute("alpha",new F(r,1)),u.setAttribute("mixv",new F(h,1));const E=new N(u,this._tailMat),b=new f;b.add(new d(new y(1.1,12,12),new x({color:16776688,blending:w,depthWrite:!1,transparent:!0}))),b.add(new d(new y(3,16,16),new x({color:13625599,transparent:!0,opacity:.35,blending:w,depthWrite:!1,side:$}))),this.group.add(E,b),this._active={curve:i,line:E,geo:u,head:b,age:0,life:5.5}}update(t,o,n=!1){if(n)return;if(!this._active){this._nextSpawn-=t,this._nextSpawn<=0&&(this._spawn(),this._nextSpawn=35+Math.random()*35);return}const e=this._active;e.age+=t;const a=Math.min(1,e.age/e.life);e.curve.getPoint(a,M),e.curve.getTangent(a,A),e.head.position.copy(M);const c=Math.min(1,a/.12,(1-a)/.18),i=e.geo.attributes.position.array,l=e.geo.attributes.alpha.array;for(let r=0;r<v;r++){const h=r/(v-1),u=h*at;i[r*3]=M.x-A.x*u,i[r*3+1]=M.y-A.y*u,i[r*3+2]=M.z-A.z*u,l[r]=Math.pow(1-h,1.5)*c}e.geo.attributes.position.needsUpdate=!0,e.geo.attributes.alpha.needsUpdate=!0,e.head.scale.setScalar(c),a>=1&&(this.group.remove(e.line,e.head),e.geo.dispose(),e.head.traverse(r=>{r.isMesh&&(r.geometry.dispose(),r.material.dispose())}),this._active=null)}}const mt=Object.freeze(Object.defineProperty({__proto__:null,Comet:st},Symbol.toStringTag,{value:"Module"})),R=48,it=34,T=Math.PI*1.15,rt=`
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
`,ct=`
  uniform float time;
  uniform float motion;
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

    float a = vFade * xFade * curtains * 0.2;
    gl_FragColor = vec4(col, a);
  }
`;class lt{constructor(){this.group=new f,this._mat=new H({uniforms:{time:{value:Math.random()*100},motion:{value:1}},vertexShader:rt,fragmentShader:ct,transparent:!0,depthWrite:!1,blending:w,side:j});const t=new G(R,R,it,96,12,!0,-T/2,T),o=new d(t,this._mat);o.position.y=14,this.group.add(o)}update(t,o,n=!1){this._mat.uniforms.motion.value=n?0:1,n||(this._mat.uniforms.time.value=o)}}const ft=Object.freeze(Object.defineProperty({__proto__:null,Aurora:lt},Symbol.toStringTag,{value:"Module"}));export{ut as A,mt as C,pt as F,O as R,ft as a,X as l,dt as s};
