/**
 * Custom GLSL Shaders for Modelopolis V5:
 * 1. Volumetric Horizon Sky Gradient Dome
 * 2. Anti-aliased fwidth() Animated Architectural Deck & Sonar Ground Shader
 * 3. PRReviewer Laser Scanner Curtain Shader
 */
import * as THREE from 'three';

export function createSkyGradientDome(): {
  mesh: THREE.Mesh;
  update: (elapsed: number, activeHour: number) => void;
} {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x02050d) },
      uMidColor: { value: new THREE.Color(0x0a1633) },
      uHorizonColor: { value: new THREE.Color(0x163266) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        // Subtle atmospheric horizon glow band
        float glow = exp(-abs(h - 0.02) * 18.0) * 0.22;
        col += vec3(0.14, 0.42, 0.78) * glow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1150, 32, 24), mat);
  mesh.name = 'skyDome';

  function update(elapsed: number, activeHour: number) {
    mat.uniforms.uTime.value = elapsed;
    const isDay = activeHour >= 8 && activeHour < 18;
    mat.uniforms.uHorizonColor.value.lerp(new THREE.Color(isDay ? 0x1b3b75 : 0x10254f), 0.05);
    mat.uniforms.uMidColor.value.lerp(new THREE.Color(isDay ? 0x0d1f47 : 0x071026), 0.05);
  }

  return { mesh, update };
}

export function createAnimatedDeckGround(): {
  mesh: THREE.Mesh;
  update: (elapsed: number) => void;
} {
  const mat = new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uGridColor: { value: new THREE.Color(0x1e3a6e) },
      uSubGridColor: { value: new THREE.Color(0x0c1730) },
      uBaseColor: { value: new THREE.Color(0x04070f) },
      uPulseColor: { value: new THREE.Color(0x22d3ee) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uGridColor;
      uniform vec3 uSubGridColor;
      uniform vec3 uBaseColor;
      uniform vec3 uPulseColor;
      varying vec3 vWorldPos;

      float gridFactor(vec2 coord, float scale, float width) {
        vec2 p = coord / scale;
        vec2 grid = abs(fract(p - 0.5) - 0.5) / fwidth(p);
        float line = min(grid.x, grid.y);
        return 1.0 - min(line / width, 1.0);
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float dist = length(xz);

        float minorG = gridFactor(xz, 16.0, 1.0);
        float majorG = gridFactor(xz, 64.0, 1.4);

        // Fade grid gracefully toward outer horizon so zero harsh cutoff occurs
        float radialFade = 1.0 - smoothstep(260.0, 680.0, dist);

        vec3 col = uBaseColor;
        col = mix(col, uSubGridColor, minorG * 0.48 * radialFade);
        col = mix(col, uGridColor, majorG * 0.78 * radialFade);

        // Architectural radial coordinate rings + gentle outward telemetry wave
        float ring1 = exp(-abs(dist - 88.0) * 0.45) * 0.45;
        float ring2 = exp(-abs(dist - 250.0) * 0.25) * 0.28;
        float waveR = mod(uTime * 34.0, 360.0);
        float sonar = exp(-abs(dist - waveR) * 0.32) * (1.0 - smoothstep(100.0, 360.0, waveR)) * 0.22;

        col += uPulseColor * (ring1 + ring2 + sonar);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.receiveShadow = true;
  mesh.name = 'animatedGround';

  return {
    mesh,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
  };
}

export function createScannerCurtainShader(): {
  mat: THREE.ShaderMaterial;
  update: (elapsed: number) => void;
} {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x22d3ee) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float scanPos = 0.5 + 0.42 * sin(uTime * 2.2);
        float beam = exp(-abs(vUv.y - scanPos) * 18.0);
        float edge = sin(vUv.x * 3.14159) * 0.22;
        float alpha = clamp(edge * 0.35 + beam * 0.65, 0.0, 0.85);
        gl_FragColor = vec4(uColor * (1.0 + beam * 0.8), alpha);
      }
    `,
  });

  return {
    mat,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
  };
}
