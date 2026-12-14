import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type LumiAnimationState = 'idle' | 'wave' | 'walk' | 'interact' | 'celebrate';

interface LumiCanvas3DProps {
  animationState: LumiAnimationState;
  walkDirection?: -1 | 1;
  size?: number;
  className?: string;
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    grad.addColorStop(0, 'rgba(29, 31, 36, 0.42)');
    grad.addColorStop(0.55, 'rgba(29, 31, 36, 0.16)');
    grad.addColorStop(1, 'rgba(29, 31, 36, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface LumiRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  haloRing: THREE.Mesh;
  crownSpark: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  shadowTex: THREE.CanvasTexture;
  eyeMaterial: THREE.MeshStandardMaterial;
}

function buildLumiRig(): LumiRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Studio PBR Materials matching SkillSwap Deep Red × Charcoal × Silver
  const pearlCeramic = new THREE.MeshPhysicalMaterial({
    color: 0xf4f5f8,
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.6,
    clearcoatRoughness: 0.16,
  });

  const brushedSilver = new THREE.MeshPhysicalMaterial({
    color: 0xcbd2dc,
    roughness: 0.24,
    metalness: 0.78,
    clearcoat: 0.35,
  });

  const darkCharcoal = new THREE.MeshPhysicalMaterial({
    color: 0x23262d,
    roughness: 0.34,
    metalness: 0.62,
    clearcoat: 0.25,
  });

  const obsidianGlass = new THREE.MeshPhysicalMaterial({
    color: 0x101217,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const crimsonEnamel = new THREE.MeshPhysicalMaterial({
    color: 0x8b1a22,
    roughness: 0.22,
    metalness: 0.32,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
  });

  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff5f5,
    emissive: 0xfca5a5,
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.05,
  });

  const sparkMaterial = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.35,
  });

  // 1. Sculpted Lathe Torso Silhouette
  const torsoProfile = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(0.18, -0.5),
    new THREE.Vector2(0.32, -0.34),
    new THREE.Vector2(0.36, -0.1),
    new THREE.Vector2(0.31, 0.14),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.0, 0.25),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 40);
  const torso = new THREE.Mesh(torsoGeo, pearlCeramic);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Crimson waist/collar accent ring
  const waistCollar = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.036, 16, 48), crimsonEnamel);
  waistCollar.rotation.x = Math.PI / 2;
  waistCollar.position.set(0, 0.18, 0);
  waistCollar.castShadow = true;
  bodyGroup.add(waistCollar);

  // Front charcoal lapel inset + glowing emblem core
  const chestPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.04, 24), darkCharcoal);
  chestPlate.rotation.x = Math.PI / 2;
  chestPlate.position.set(0, -0.02, 0.335);
  bodyGroup.add(chestPlate);

  const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), crimsonEnamel);
  chestGem.position.set(0, -0.02, 0.365);
  bodyGroup.add(chestGem);

  // 2. Sculpted Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.02);
  bodyGroup.add(headGroup);

  const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.38, 36, 28), pearlCeramic);
  headShell.scale.set(1.08, 0.94, 0.98);
  headShell.castShadow = true;
  headShell.receiveShadow = true;
  headGroup.add(headShell);

  // Charcoal visor bezel
  const visorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 16, 44), darkCharcoal);
  visorBezel.scale.set(1.22, 0.78, 0.65);
  visorBezel.position.set(0, -0.01, 0.285);
  headGroup.add(visorBezel);

  // Glossy obsidian face screen
  const visorGlass = new THREE.Mesh(new THREE.SphereGeometry(0.285, 28, 22), obsidianGlass);
  visorGlass.scale.set(1.04, 0.66, 0.45);
  visorGlass.position.set(0, -0.01, 0.245);
  headGroup.add(visorGlass);

  // Expressive Eyes
  const eyeGeo = new THREE.CapsuleGeometry(0.036, 0.05, 8, 16);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMaterial);
  leftEye.position.set(-0.11, 0.0, 0.372);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMaterial);
  rightEye.position.set(0.11, 0.0, 0.372);
  headGroup.add(rightEye);

  // Acoustic side ear-crests
  const earGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.06, 24);
  const leftEar = new THREE.Mesh(earGeo, darkCharcoal);
  leftEar.rotation.z = Math.PI / 2;
  leftEar.position.set(-0.42, 0.01, 0);
  headGroup.add(leftEar);

  const rightEar = new THREE.Mesh(earGeo, darkCharcoal);
  rightEar.rotation.z = Math.PI / 2;
  rightEar.position.set(0.42, 0.01, 0);
  headGroup.add(rightEar);

  const earCapGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.072, 20);
  const leftEarCap = new THREE.Mesh(earCapGeo, crimsonEnamel);
  leftEarCap.rotation.z = Math.PI / 2;
  leftEarCap.position.set(-0.425, 0.01, 0);
  headGroup.add(leftEarCap);

  const rightEarCap = new THREE.Mesh(earCapGeo, crimsonEnamel);
  rightEarCap.rotation.z = Math.PI / 2;
  rightEarCap.position.set(0.425, 0.01, 0);
  headGroup.add(rightEarCap);

  // Floating Halo Ring & Knowledge Beacon Spark above head
  const crownStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.14, 16), brushedSilver);
  crownStem.position.set(0, 0.4, 0);
  headGroup.add(crownStem);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 14, 42), crimsonEnamel);
  haloRing.rotation.x = Math.PI / 2 - 0.16;
  haloRing.position.set(0, 0.51, 0);
  headGroup.add(haloRing);

  const crownSpark = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), sparkMaterial);
  crownSpark.position.set(0, 0.53, 0);
  headGroup.add(crownSpark);

  // 3. Articulated Side Wing-Paws
  const buildArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 0.08, 0.04);

    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.19, 10, 20), pearlCeramic);
    armMesh.position.set(side * 0.04, -0.14, 0);
    armMesh.rotation.z = side * 0.22;
    armMesh.castShadow = true;
    pivot.add(armMesh);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.018, 12, 24), crimsonEnamel);
    cuff.rotation.x = Math.PI / 2;
    cuff.rotation.y = side * 0.22;
    cuff.position.set(side * 0.055, -0.21, 0);
    pivot.add(cuff);

    const handTip = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 16), brushedSilver);
    handTip.position.set(side * 0.07, -0.27, 0.02);
    pivot.add(handTip);

    return pivot;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  bodyGroup.add(leftArmPivot);
  bodyGroup.add(rightArmPivot);

  // 4. Charcoal Hover-Feet Pods (for subtle walking stride)
  const footGeo = new THREE.CapsuleGeometry(0.075, 0.11, 8, 16);
  const leftFoot = new THREE.Mesh(footGeo, darkCharcoal);
  leftFoot.rotation.x = Math.PI / 2;
  leftFoot.position.set(-0.14, -0.56, 0.03);
  leftFoot.castShadow = true;
  bodyGroup.add(leftFoot);

  const rightFoot = new THREE.Mesh(footGeo, darkCharcoal);
  rightFoot.rotation.x = Math.PI / 2;
  rightFoot.position.set(0.14, -0.56, 0.03);
  rightFoot.castShadow = true;
  bodyGroup.add(rightFoot);

  // 5. Soft Ground Contact Shadow
  const shadowTex = createContactShadowTexture();
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, -0.78, 0);
  root.add(shadowDisc);

  return {
    root,
    bodyGroup,
    headGroup,
    leftEye,
    rightEye,
    leftArmPivot,
    rightArmPivot,
    leftFoot,
    rightFoot,
    haloRing,
    crownSpark,
    shadowDisc,
    shadowTex,
    eyeMaterial,
  };
}

export function LumiCanvas3D({
  animationState,
  walkDirection = 1,
  size = 104,
  className = '',
}: LumiCanvas3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const animStateRef = useRef<LumiAnimationState>(animationState);
  const walkDirRef = useRef<-1 | 1>(walkDirection);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    animStateRef.current = animationState;
  }, [animationState]);

  useEffect(() => {
    walkDirRef.current = walkDirection;
  }, [walkDirection]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;

    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) {
        setWebglFailed(true);
        return;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;
    renderer.setSize(size, size);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0.22, 0.34, 3.35);
    camera.lookAt(0, 0.08, 0);

    // 3-point studio lighting
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x1d1f24, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5ea, 2.2);
    keyLight.position.set(2.5, 4.2, 3.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfca5a5, 1.05);
    rimLight.position.set(-3.0, 2.0, -2.5);
    scene.add(rimLight);

    const rig = buildLumiRig();
    scene.add(rig.root);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    // Blink scheduler state (zero allocation inside loop)
    let nextBlinkAt = 2.4;
    let blinkProgress = 0;
    let isBlinking = false;

    function applyPoseAndRender(dt: number, elapsed: number) {
      const state = animStateRef.current;

      // Natural blinking
      if (!prefersReducedMotion) {
        if (!isBlinking && elapsed >= nextBlinkAt) {
          isBlinking = true;
          blinkProgress = 0;
        }
        if (isBlinking) {
          blinkProgress += dt * 7.5;
          const blinkScale =
            blinkProgress < 0.5
              ? THREE.MathUtils.lerp(1, 0.08, blinkProgress * 2)
              : THREE.MathUtils.lerp(0.08, 1, (blinkProgress - 0.5) * 2);
          rig.leftEye.scale.y = blinkScale;
          rig.rightEye.scale.y = blinkScale;
          if (blinkProgress >= 1) {
            isBlinking = false;
            rig.leftEye.scale.y = 1;
            rig.rightEye.scale.y = 1;
            nextBlinkAt = elapsed + 2.8 + Math.random() * 2.6;
          }
        }
      }

      // Target transforms per animation state
      let targetBodyY = 0;
      let targetBodyRotY = -0.14;
      let targetBodyRotX = 0;
      let targetHeadRotX = 0;
      let targetHeadRotY = 0;
      let targetHeadRotZ = 0;
      let targetLeftArmZ = 0;
      let targetRightArmZ = 0;
      let targetLeftArmX = 0;
      let targetRightArmX = 0;
      let targetLeftFootZ = 0;
      let targetRightFootZ = 0;
      let targetEyeGlow = 1.45;

      if (prefersReducedMotion) {
        if (state === 'wave') {
          targetRightArmZ = 2.05;
          targetHeadRotZ = -0.08;
        } else if (state === 'celebrate') {
          targetLeftArmZ = -2.25;
          targetRightArmZ = 2.25;
          targetEyeGlow = 2.1;
        }
      } else if (state === 'wave') {
        targetBodyY = Math.sin(elapsed * 2.8) * 0.045;
        targetBodyRotY = 0.08;
        targetHeadRotZ = -0.09 + Math.sin(elapsed * 3.0) * 0.04;
        targetHeadRotY = 0.08;
        targetRightArmZ = 2.15 + Math.sin(elapsed * 9.5) * 0.34;
        targetRightArmX = -0.25;
        targetLeftArmZ = -0.08;
        targetEyeGlow = 1.75;
      } else if (state === 'walk') {
        const stride = elapsed * 10.5;
        targetBodyY = Math.abs(Math.sin(stride)) * 0.075;
        targetBodyRotY = walkDirRef.current * 0.52;
        targetBodyRotX = 0.1;
        targetHeadRotX = -0.06;
        targetLeftArmX = Math.sin(stride) * 0.65;
        targetRightArmX = -Math.sin(stride) * 0.65;
        targetLeftFootZ = Math.sin(stride) * 0.09;
        targetRightFootZ = -Math.sin(stride) * 0.09;
      } else if (state === 'interact') {
        targetBodyY = 0.06 + Math.abs(Math.sin(elapsed * 7.2)) * 0.06;
        targetBodyRotY = Math.sin(elapsed * 4.0) * 0.16;
        targetHeadRotX = -0.1 + Math.sin(elapsed * 8.0) * 0.08;
        targetLeftArmZ = -0.45 - Math.sin(elapsed * 7.2) * 0.22;
        targetRightArmZ = 0.45 + Math.sin(elapsed * 7.2) * 0.22;
        targetEyeGlow = 2.0;
      } else if (state === 'celebrate') {
        targetBodyY = Math.abs(Math.sin(elapsed * 8.5)) * 0.16;
        targetBodyRotY = elapsed * 4.2;
        targetHeadRotX = -0.14;
        targetLeftArmZ = -2.25 + Math.sin(elapsed * 11) * 0.25;
        targetRightArmZ = 2.25 - Math.sin(elapsed * 11) * 0.25;
        targetEyeGlow = 2.35;
      } else {
        // Gentle idle float & breathing tilt
        targetBodyY = Math.sin(elapsed * 2.1) * 0.055;
        targetBodyRotY = -0.14 + Math.sin(elapsed * 0.9) * 0.12;
        targetHeadRotZ = Math.sin(elapsed * 1.4) * 0.045;
        targetHeadRotX = Math.sin(elapsed * 1.7) * 0.03;
        targetLeftArmZ = -0.06 + Math.sin(elapsed * 2.1) * 0.05;
        targetRightArmZ = 0.06 - Math.sin(elapsed * 2.1) * 0.05;
      }

      const dampFactor = 10;
      rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, targetBodyY, dampFactor, dt);
      if (state === 'celebrate' && !prefersReducedMotion) {
        rig.bodyGroup.rotation.y += dt * 4.2;
      } else {
        // Keep angle wrapped cleanly near front when returning from celebrate spin
        const currentY = rig.bodyGroup.rotation.y % (Math.PI * 2);
        rig.bodyGroup.rotation.y = currentY;
        rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, targetBodyRotY, dampFactor, dt);
      }
      rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, targetBodyRotX, dampFactor, dt);

      rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadRotX, dampFactor, dt);
      rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadRotY, dampFactor, dt);
      rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, targetHeadRotZ, dampFactor, dt);

      rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, targetLeftArmZ, dampFactor, dt);
      rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, targetRightArmZ, dampFactor, dt);
      rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, targetLeftArmX, dampFactor, dt);
      rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, targetRightArmX, dampFactor, dt);

      rig.leftFoot.position.z = THREE.MathUtils.damp(rig.leftFoot.position.z, 0.03 + targetLeftFootZ, 12, dt);
      rig.rightFoot.position.z = THREE.MathUtils.damp(rig.rightFoot.position.z, 0.03 + targetRightFootZ, 12, dt);

      rig.eyeMaterial.emissiveIntensity = THREE.MathUtils.damp(
        rig.eyeMaterial.emissiveIntensity,
        targetEyeGlow,
        8,
        dt,
      );

      // Subtle floating halo & knowledge spark orbit
      if (!prefersReducedMotion) {
        rig.haloRing.rotation.z += dt * (state === 'celebrate' ? 3.2 : 0.9);
        rig.crownSpark.rotation.y += dt * (state === 'celebrate' ? 4.5 : 1.6);
        rig.crownSpark.position.y = 0.53 + Math.sin(elapsed * 3.2) * 0.018;
      }

      // Ground shadow subtly responds to height
      const shadowScale = 1 - Math.max(0, rig.bodyGroup.position.y) * 0.7;
      rig.shadowDisc.scale.setScalar(shadowScale);
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        timerId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      applyPoseAndRender(dt, elapsed);
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.remove(rig.root);
      disposeObject3D(rig.root);
      rig.shadowTex.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    };
  }, [size]);

  if (webglFailed) {
    return (
      <div
        className={`flex items-center justify-center ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 96 96" className="w-full h-full">
          <ellipse cx="48" cy="86" rx="22" ry="5" fill="rgba(29,31,36,0.22)" />
          <path d="M30 48 C30 34, 66 34, 66 48 L62 74 C62 80, 34 80, 34 74 Z" fill="#F4F5F8" stroke="#1D1F24" strokeWidth="2.5" />
          <rect x="33" y="45" width="30" height="6" rx="3" fill="#8B1A22" stroke="#1D1F24" strokeWidth="2" />
          <ellipse cx="48" cy="30" rx="22" ry="18" fill="#F4F5F8" stroke="#1D1F24" strokeWidth="2.5" />
          <rect x="33" y="21" width="30" height="16" rx="8" fill="#17191E" stroke="#23262D" strokeWidth="2" />
          <rect x="39" y="25" width="5" height="8" rx="2.5" fill="#FCA5A5" />
          <rect x="52" y="25" width="5" height="8" rx="2.5" fill="#FCA5A5" />
          <circle cx="48" cy="9" r="4" fill="#FBBF24" stroke="#1D1F24" strokeWidth="1.8" />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={className}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
