/**
 * Custom GLSL Shaders & Post-Processing Effects:
 * - Volumetric light cones (streetlamps, headlights, porch lamps, sleigh lantern)
 * - Aurora Borealis shimmering sky ribbons
 * - Subsurface scattering (SSS) & glittering snow sparkle shader injection
 * - Motion blur ShaderPass (velocity-driven radial blur)
 * - Cinematic winter color grading ShaderPass (split toning, vignette, subtle grain)
 */
import * as THREE from 'three';

/**
 * Volumetric additive light cone material with soft edge fade & distance attenuation.
 */
export function createVolumetricConeMaterial(colorHex = 0xffd796, intensity = 0.22) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewPos);
        float fresnel = pow(abs(dot(n, v)), 1.65);
        float vertical = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.08, 1.0 - vUv.y);
        float shimmer = 0.9 + 0.1 * sin(vUv.y * 18.0 - uTime * 2.2 + vUv.x * 6.28);
        float alpha = fresnel * vertical * uIntensity * shimmer;
        gl_FragColor = vec4(uColor * (0.85 + vUv.y * 0.45), alpha);
      }
    `,
  });
}

/**
 * Animated Aurora Borealis curtain ribbon shader.
 */
export function createAuroraMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x28f5b8) },
      uColorB: { value: new THREE.Color(0x5f7dff) },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.018 + uTime * 0.25) * 28.0 + sin(p.x * 0.045 - uTime * 0.18) * 12.0;
        p.y += sin(p.x * 0.03 + uTime * 0.3) * 6.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float noise(float x) {
        float i = floor(x);
        float f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(hash(i), hash(i + 1.0), f);
      }
      void main() {
        float rays = noise(vUv.x * 26.0 + uTime * 0.22) * 0.65 + noise(vUv.x * 62.0 - uTime * 0.35) * 0.35;
        float horiz = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float vert = smoothstep(0.0, 0.24, vUv.y) * pow(1.0 - vUv.y, 1.85);
        vec3 col = mix(uColorA, uColorB, smoothstep(0.2, 0.85, vUv.y));
        float a = rays * horiz * vert * 0.34;
        gl_FragColor = vec4(col * 1.4, a);
      }
    `,
  });
}

/**
 * Enhances a MeshStandardMaterial with subtle Subsurface Scattering (SSS) wrap light
 * + crisp animated micro-crystal snow sparkle glints!
 */
export function applySnowSSSShader(material, options = {}) {
  const sssColor = new THREE.Color(options.sssColor ?? 0x5ea8ff);
  const sssStrength = options.sssStrength ?? 0.38;
  const sparkleStrength = options.sparkleStrength ?? 0.9;
  const footprintTex = options.footprintTex ?? null;
  const worldSpan = options.worldSpan ?? 240.0;

  material.userData.uTime = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = material.userData.uTime;
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: sssStrength };
    shader.uniforms.uSparkleStrength = { value: sparkleStrength };
    shader.uniforms.uHasFootprint = { value: footprintTex ? 1.0 : 0.0 };
    shader.uniforms.uFootprintTex = { value: footprintTex };
    shader.uniforms.uWorldSpan = { value: worldSpan };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSnowWorldPos;
         varying vec3 vSnowWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 snowWp = modelMatrix * vec4(transformed, 1.0);
         vSnowWorldPos = snowWp.xyz;
         vSnowWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform vec3 uSssColor;
         uniform float uSssStrength;
         uniform float uSparkleStrength;
         uniform float uHasFootprint;
         uniform sampler2D uFootprintTex;
         uniform float uWorldSpan;
         varying vec3 vSnowWorldPos;
         varying vec3 vSnowWorldNormal;
         float snowHash31(vec3 p) {
           p = fract(p * 0.1031);
           p += dot(p, p.yzx + 33.33);
           return fract((p.x + p.y) * p.z);
         }`
      )
      .replace(
        '#include <dithering_fragment>',
        `
         // Subsurface scattering backlit blue-teal winter wrap glow
         vec3 snowViewDir = normalize(cameraPosition - vSnowWorldPos);
         float snowRim = pow(1.0 - max(0.0, dot(normalize(vSnowWorldNormal), snowViewDir)), 2.6);
         vec3 moonDir = normalize(vec3(0.55, 0.55, -0.62));
         float snowWrap = pow(clamp(dot(snowViewDir, -moonDir) * 0.5 + 0.5, 0.0, 1.0), 3.0);
         gl_FragColor.rgb += uSssColor * (snowRim * 0.28 + snowWrap * 0.16) * uSssStrength;

         // Micro-crystal snow sparkle glint (light glow li qor yaltirashi) - fast distance early-out
         float snowDist = length(cameraPosition - vSnowWorldPos);
         if (uSparkleStrength > 0.01 && snowDist < 42.0) {
           vec3 cell = floor(vSnowWorldPos * 12.0);
           float rnd = snowHash31(cell);
           float distFade = smoothstep(42.0, 4.0, snowDist);
           float viewTwinkle = pow(max(0.0, sin(dot(cell, vec3(1.7, 2.3, 3.1)) + snowViewDir.x * 18.0 + snowViewDir.z * 16.0 + uTime * 0.8)), 30.0);
           float sparkle = step(0.955, rnd) * viewTwinkle * distFade * uSparkleStrength;
           gl_FragColor.rgb += vec3(0.95, 0.98, 1.25) * sparkle * 1.45;
         }

         // Dynamic persistent footprints & snowball splats on village snow
         if (uHasFootprint > 0.5) {
           vec2 fpUv = (vSnowWorldPos.xz / uWorldSpan) + 0.5;
           if (fpUv.x > 0.01 && fpUv.x < 0.99 && fpUv.y > 0.01 && fpUv.y < 0.99) {
             vec4 fp = texture2D(uFootprintTex, fpUv);
             // Dark cool blue trough inside footprint
             gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.48, 0.60, 0.78), fp.r * 0.72);
             // Bright raised crisp snow rim / snowball splat
             gl_FragColor.rgb += vec3(0.28, 0.34, 0.42) * fp.g * 0.65;
           }
         }
         #include <dithering_fragment>`
      );
  };
  material.customProgramCacheKey = () => `snow_sss_${footprintTex ? 'fp' : 'base'}_${sssStrength.toFixed(2)}`;
  return material;
}

/**
 * Simple SSS backlit shader hook for reindeer ears, snowmen, and glowing lanterns.
 */
export function applyObjectSSS(material, sssColor = 0xff7a52, strength = 0.25) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uObjSss = { value: new THREE.Color(sssColor) };
    shader.uniforms.uObjSssStr = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uObjSss;
         uniform float uObjSssStr;`
      )
      .replace(
        '#include <dithering_fragment>',
        `float objFres = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
         gl_FragColor.rgb += uObjSss * objFres * uObjSssStr;
         #include <dithering_fragment>`
      );
  };
  material.customProgramCacheKey = () => `obj_sss_${sssColor}_${strength}`;
  return material;
}

/**
 * Radial / directional camera & sprint Motion Blur ShaderPass.
 */
export const MotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uDirection: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform vec2 uDirection;
    varying vec2 vUv;
    void main() {
      if (uStrength < 0.0005) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec2 radial = (vUv - 0.5) * uStrength * 0.45;
      vec2 stepVec = (uDirection * uStrength + radial) / 6.0;
      vec4 sum = vec4(0.0);
      for (int i = 0; i < 6; i++) {
        float t = float(i) - 2.5;
        sum += texture2D(tDiffuse, clamp(vUv + stepVec * t, 0.001, 0.999));
      }
      gl_FragColor = sum / 6.0;
    }
  `,
};

/**
 * Cinematic Winter Color Grading Pass:
 * cool twilight shadows + warm lantern highlights + subtle vignette + fine film grain.
 */
export const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uSaturation: { value: 1.14 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.28 },
    uWarmth: { value: 0.04 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uWarmth;
    varying vec2 vUv;

    float filmRand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Split toning: cool blue shadows, warm amber highlights
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.90, 0.96, 1.08);
      vec3 highlightTint = vec3(1.0 + uWarmth * 1.4, 1.0 + uWarmth * 0.4, 1.0 - uWarmth * 0.9);
      col *= mix(shadowTint, highlightTint, smoothstep(0.08, 0.82, lum));

      // Saturation
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, uSaturation);

      // Gentle contrast curve
      col = max(vec3(0.0), (col - 0.5) * uContrast + 0.5);

      // Cinematic vignette
      vec2 d = (vUv - 0.5) * 1.45;
      float vig = 1.0 - smoothstep(0.42, 1.25, dot(d, d)) * uVignette;
      col *= vig;

      // Ultra-subtle film grain
      col += (filmRand(vUv * 512.0 + fract(uTime)) - 0.5) * 0.008;

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};
