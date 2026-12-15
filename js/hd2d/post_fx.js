"use strict";

(function (H) {
  const T = H.THREE;
  const BRIGHT = `
    vec3 effect(vec2 uv) {
      vec3 c = texture2D(source, uv).rgb;
      float peak = max(max(c.r,c.g),c.b);
      return min(c,vec3(3.)) * smoothstep(.86,1.35,peak);
    }`;
  const BLUR = `
    vec3 effect(vec2 uv) {
      vec3 c = vec3(0.);
      for(int i=-1;i<=1;i++){
        for(int j=-1;j<=1;j++){
          c += texture2D(source,uv+vec2(float(i),float(j))*pixel*1.4).rgb;
        }
      }
      return c / 9.;
    }`;
  const COMPOSITE = `
    uniform sampler2D bloom;
    uniform float focus;
    uniform float heat;
    uniform float clock;
    vec3 effect(vec2 uv) {
      uv.x += heat * pixel.x * sin(uv.y * 170. + clock * 4.) * sin(uv.x * 38. + clock) * 1.8;
      float edge = smoothstep(.34,.96,abs(uv.y-focus)/max(.2,uv.y < focus ? focus : 1.-focus));
      vec2 d = pixel * edge * 2.45;
      vec3 c = texture2D(source,uv).rgb * .4;
      c += .15 * (texture2D(source,uv+d).rgb + texture2D(source,uv-d).rgb
        + texture2D(source,uv+vec2(d.x,-d.y)).rgb + texture2D(source,uv+vec2(-d.x,d.y)).rgb);
      float shade = 1. - smoothstep(.035,.36,dot(c,vec3(.2126,.7152,.0722)));
      c *= mix(vec3(1.035),vec3(.94,.89,.88),shade);
      c += texture2D(bloom,uv).rgb * vec3(.195,.144,.086);
      vec2 v = uv - .5;
      return c * (1. - dot(v,v) * vec3(.36,.49,.62));
    }`;

  function pass(effect, final = false) {
    return new T.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { source: { value: null }, pixel: { value: new T.Vector2() },
        heat: { value: 0 }, clock: { value: 0 },
        bloom: { value: null }, focus: { value: .5 } },
      vertexShader: `
        varying vec2 coord;
        void main() {
          coord = uv;
          gl_Position = vec4(position.xy,0.,1.);
        }`,
      fragmentShader: `
        varying vec2 coord;
        uniform sampler2D source;
        uniform vec2 pixel;
        ${effect}
        void main(){
          gl_FragColor = vec4(effect(coord),1.);
          ${final ? "#include <tonemapping_fragment>\n#include <colorspace_fragment>" : ""}
        }`,
    });
  }

  class PostFx {
    constructor(renderer) {
      this.renderer = renderer;
      this.enabled = true;
      this.slow = 0;
      this.average = 16;
      this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.passes = [pass(BRIGHT), pass(BLUR), pass(COMPOSITE, true)];
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.passes[0]);
      this.quad.frustumCulled = false;
      this.targets = [];
    }

    resize(allocate = true) {
      for (const target of this.targets) target.dispose();
      this.targets = [];
      if (!allocate || !this.enabled) return;
      const { x, y } = this.renderer.getDrawingBufferSize(new T.Vector2());
      const type = this.renderer.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType;
      this.targets.push(new T.WebGLRenderTarget(x, y, { type }));
      for (let i = 0; i < 2; i++) {
        this.targets.push(new T.WebGLRenderTarget(Math.ceil(x / 4), Math.ceil(y / 4), { depthBuffer: false, type }));
      }
    }

    composite(shift) {
      const [main, bright, blur] = this.targets;
      const final = this.passes[2].uniforms;
      final.bloom.value = blur.texture;
      final.focus.value = .5 - shift + .02;
      this.passes.forEach((material, i) => {
        const source = i === 1 ? bright : main;
        material.uniforms.source.value = source.texture;
        material.uniforms.pixel.value.set(1 / source.width, 1 / source.height);
        this.quad.material = material;
        this.renderer.setRenderTarget([bright, blur, null][i]);
        this.renderer.render(this.quad, this.camera);
      });
    }

    draw(core, ms) {
      const r = this.renderer;
      if (this.enabled) {
        this.average += .12 * (Math.min(ms, 180) - this.average);
        this.slow = this.average > 47 ? this.slow + 1 : 0;
        if (this.slow >= 20) this.dispose();
      }
      if (this.enabled) {
        try {
          if (!this.targets.length) this.resize();
          r.setRenderTarget(this.targets[0]);
          r.render(core.scene, core.camera);
          const uniforms = this.passes[2].uniforms;
          uniforms.heat.value = core.skyFx?.weather === "heatwave" ? 1 : 0;
          uniforms.clock.value = core.skyFx?.uniforms?.time.value || 0;
          this.composite(core.shift);
          return;
        } catch (error) {
          console.warn("HD-2D post-FX disabled", error);
          r.setRenderTarget(null);
          this.dispose();
        }
      }
      r.render(core.scene, core.camera);
    }

    dispose() {
      if (!this.enabled) return;
      this.enabled = false;
      this.resize();
      this.quad.geometry.dispose();
      for (const material of this.passes) material.dispose();
    }
  }
  H.PostFx = PostFx;
})(window.AgentpiaViewer.hd2d);
