import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ARTWORK_PATHS } from '../data/assets.ts';

export type SkillDomain3D = 'Programming' | 'Design' | 'Music' | 'Academics' | 'Business';

interface Props {
  activeDomain: SkillDomain3D;
  onSelectDomain?: (domain: SkillDomain3D) => void;
}

export const SKILL_DOMAINS_3D: SkillDomain3D[] = [
  'Programming',
  'Design',
  'Music',
  'Academics',
  'Business',
];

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

function buildArtifactGroup(domain: SkillDomain3D): THREE.Group {
  const group = new THREE.Group();

  const darkAlloy = new THREE.MeshPhysicalMaterial({
    color: 0x1e222b,
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.25,
    clearcoatRoughness: 0.2,
  });
  const brushedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.92,
    roughness: 0.2,
    clearcoat: 0.4,
    clearcoatRoughness: 0.15,
  });
  const matteObsidian = new THREE.MeshStandardMaterial({
    color: 0x0f1117,
    metalness: 0.12,
    roughness: 0.76,
  });
  const slateScreen = new THREE.MeshStandardMaterial({
    color: 0x162235,
    emissive: 0x0c192c,
    emissiveIntensity: 0.85,
    metalness: 0.2,
    roughness: 0.14,
  });
  const amberGlow = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.72,
    metalness: 0.3,
    roughness: 0.18,
    clearcoat: 0.5,
  });

  // Ground pedestal disc
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.65, 0.1, 48),
    matteObsidian,
  );
  plinth.position.y = 0.05;
  plinth.receiveShadow = true;
  group.add(plinth);

  const brassRing = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.025, 16, 64), brushedBrass);
  brassRing.rotation.x = Math.PI / 2;
  brassRing.position.y = 0.105;
  group.add(brassRing);

  if (domain === 'Programming') {
    // Original Programming 3D model: Anodized laptop + trackpad + key deck + code block bars
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 1.2), darkAlloy);
    base.position.set(0, 0.16, 0.18);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const trackpad = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.015, 0.36), matteObsidian);
    trackpad.position.set(0, 0.205, 0.52);
    group.add(trackpad);

    const keyDeck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.025, 0.56), matteObsidian);
    keyDeck.position.set(0, 0.21, 0.02);
    group.add(keyDeck);

    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.2, -0.4);
    lidGroup.rotation.x = -0.24;

    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.12, 0.06), darkAlloy);
    lid.position.set(0, 0.56, 0);
    lid.castShadow = true;
    lidGroup.add(lid);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.98), slateScreen);
    screen.position.set(0, 0.56, 0.032);
    lidGroup.add(screen);

    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.65 + (i % 2) * 0.42, 0.06, 0.015),
        i === 1 ? amberGlow : brushedBrass,
      );
      bar.position.set(-0.2 + (i % 2) * 0.12, 0.78 - i * 0.16, 0.045);
      lidGroup.add(bar);
    }
    group.add(lidGroup);
  } else if (domain === 'Design') {
    // Original Design 3D model: Tilted pen tablet + amber optical prism + drafting stylus
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.7), matteObsidian);
    stand.position.set(0, 0.22, -0.1);
    stand.castShadow = true;
    group.add(stand);

    const tablet = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 1.25), darkAlloy);
    tablet.position.set(0, 0.44, 0.05);
    tablet.rotation.x = 0.26;
    tablet.castShadow = true;
    tablet.receiveShadow = true;
    group.add(tablet);

    const canvasSurface = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.02, 0.98), slateScreen);
    canvasSurface.position.set(0, 0.48, 0.05);
    canvasSurface.rotation.x = 0.26;
    group.add(canvasSurface);

    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), amberGlow);
    prism.position.set(-0.52, 0.85, 0.18);
    prism.castShadow = true;
    prism.name = 'floatingPrism';
    group.add(prism);

    const stylus = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 1.15, 20), brushedBrass);
    stylus.rotation.z = Math.PI / 2.2;
    stylus.rotation.y = 0.4;
    stylus.position.set(0.35, 0.62, 0.35);
    stylus.castShadow = true;
    group.add(stylus);
  } else if (domain === 'Music') {
    // Original Music 3D model: Planar headphones + studio condenser microphone
    const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.07, 32), darkAlloy);
    standBase.position.set(-0.35, 0.14, 0);
    standBase.castShadow = true;
    group.add(standBase);

    const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 20), darkAlloy);
    micStem.position.set(-0.35, 0.6, 0);
    micStem.castShadow = true;
    group.add(micStem);

    const micCapsule = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.3, 12, 24), brushedBrass);
    micCapsule.position.set(-0.35, 1.15, 0);
    micCapsule.castShadow = true;
    group.add(micCapsule);

    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.05, 16, 40, Math.PI),
      matteObsidian,
    );
    headband.position.set(0.42, 0.62, 0.1);
    headband.castShadow = true;
    group.add(headband);

    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 28), darkAlloy);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.02, 0.46, 0.1);
    earL.castShadow = true;
    group.add(earL);

    const earR = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 28), darkAlloy);
    earR.rotation.z = Math.PI / 2;
    earR.position.set(0.86, 0.46, 0.1);
    earR.castShadow = true;
    group.add(earR);
  } else if (domain === 'Academics') {
    // Original Academics 3D model: Brass scientific gyroscopic orrery + glass prism core
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), amberGlow);
    core.position.set(0, 0.85, 0);
    core.castShadow = true;
    core.name = 'orreryCore';
    group.add(core);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.03, 16, 60), brushedBrass);
    ring1.position.set(0, 0.85, 0);
    ring1.rotation.x = 0.6;
    ring1.castShadow = true;
    ring1.name = 'orreryRing1';
    group.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.025, 16, 60), darkAlloy);
    ring2.position.set(0, 0.85, 0);
    ring2.rotation.y = 0.9;
    ring2.rotation.x = -0.4;
    ring2.castShadow = true;
    ring2.name = 'orreryRing2';
    group.add(ring2);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.42, 24), darkAlloy);
    pillar.position.set(0, 0.3, 0);
    pillar.castShadow = true;
    group.add(pillar);
  } else {
    // Original Business 3D model: Architectural stepped bars & balance monument
    const baseTray = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.72), matteObsidian);
    baseTray.position.set(0, 0.14, 0);
    baseTray.castShadow = true;
    group.add(baseTray);

    const heights = [0.48, 0.78, 1.12, 1.42];
    heights.forEach((h, i) => {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, h, 0.32),
        i === 3 ? brushedBrass : i === 2 ? amberGlow : darkAlloy,
      );
      bar.position.set(-0.6 + i * 0.4, 0.14 + h / 2, 0);
      bar.castShadow = true;
      bar.receiveShadow = true;
      group.add(bar);
    });
  }

  return group;
}

export function ThreeSkillShowcase({ activeDomain, onSelectDomain }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const artifactRef = useRef<THREE.Group | null>(null);
  const transitionScaleRef = useRef<number>(1.34);
  const [webglFailed, setWebglFailed] = useState(false);

  // Effect 1: Initialize WebGLRenderer, lighting, shadows & controls ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;

    try {
      const testCanvas = document.createElement('canvas');
      const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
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

    const getSize = () => ({
      w: Math.max(280, container.clientWidth || container.parentElement?.clientWidth || 560),
      h: Math.max(280, container.clientHeight || container.parentElement?.clientHeight || 460),
    });

    const initialSize = getSize();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(initialSize.w, initialSize.h);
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
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, initialSize.w / initialSize.h, 0.1, 50);
    // Closer camera position to significantly increase visual size inside showcase
    camera.position.set(2.35, 1.72, 2.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.target.set(0, 0.78, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;

    // Improved 3-point studio lighting + soft contact shadow floor
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0b0d12, 0.68);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff3dc, 2.5);
    keyLight.position.set(3.8, 6.0, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.15);
    rimLight.position.set(-4.0, 3.2, -3.2);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xf59e0b, 1.1, 8);
    warmFill.position.set(1.6, 1.0, 2.2);
    scene.add(warmFill);

    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.ShadowMaterial({ opacity: 0.45 }),
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = 0;
    floorShadow.receiveShadow = true;
    scene.add(floorShadow);

    // Mount initial activeDomain artifact
    const initialGroup = buildArtifactGroup(activeDomain);
    initialGroup.scale.setScalar(1.34);
    scene.add(initialGroup);
    artifactRef.current = initialGroup;

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const art = artifactRef.current;
      if (art) {
        // Smooth category switch scale-in transition
        const targetScale = 1.34;
        if (transitionScaleRef.current < targetScale) {
          transitionScaleRef.current = Math.min(
            targetScale,
            transitionScaleRef.current + dt * 2.4,
          );
          art.scale.setScalar(transitionScaleRef.current);
        }

        if (!prefersReducedMotion) {
          art.rotation.y += dt * 0.36;
          const prism = art.getObjectByName('floatingPrism');
          if (prism) {
            prism.rotation.y += dt * 0.85;
            prism.position.y = 0.85 + Math.sin(elapsed * 1.8) * 0.05;
          }
          const core = art.getObjectByName('orreryCore');
          if (core) core.rotation.y += dt * 0.7;
          const r1 = art.getObjectByName('orreryRing1');
          if (r1) r1.rotation.z += dt * 0.45;
          const r2 = art.getObjectByName('orreryRing2');
          if (r2) r2.rotation.y -= dt * 0.35;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(tick);
    }
    tick();

    const updateRendererSize = () => {
      if (disposed) return;
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const observer = new ResizeObserver(updateRendererSize);
    observer.observe(container);
    window.addEventListener('resize', updateRendererSize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      window.removeEventListener('resize', updateRendererSize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      if (artifactRef.current) {
        scene.remove(artifactRef.current);
        disposeObject3D(artifactRef.current);
        artifactRef.current = null;
      }
      floorShadow.geometry.dispose();
      (floorShadow.material as THREE.Material).dispose();
      scene.environment?.dispose();
      sceneRef.current = null;
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Effect 2: Smoothly swap only the 3D artifact when activeDomain changes (no WebGL context recreation)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const prevRotationY = artifactRef.current ? artifactRef.current.rotation.y : 0;
    if (artifactRef.current) {
      scene.remove(artifactRef.current);
      disposeObject3D(artifactRef.current);
    }

    const nextGroup = buildArtifactGroup(activeDomain);
    nextGroup.rotation.y = prevRotationY;
    transitionScaleRef.current = 1.08;
    nextGroup.scale.setScalar(1.08);
    scene.add(nextGroup);
    artifactRef.current = nextGroup;
  }, [activeDomain]);

  const fallbackImg = ARTWORK_PATHS[activeDomain.toLowerCase()] || ARTWORK_PATHS.hero;

  return (
    <div className="relative w-full h-[380px] sm:h-[440px] lg:h-[490px] rounded-2xl overflow-hidden bg-gradient-to-b from-[#252529] via-[#1C1C1F] to-[#090909] border-2 border-[#39393E] shadow-[6px_6px_0px_#000000]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(158,32,43,0.3),transparent_62%)]"
      />

      {webglFailed ? (
        <img
          src={fallbackImg}
          alt={`${activeDomain} studio preview`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full z-[1] cursor-grab active:cursor-grabbing"
        />
      )}

      <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex items-center justify-between text-[11px] font-bold">
        <span className="px-3 py-1 rounded-lg bg-[#1C1C1F] border-2 border-[#39393E] text-[#F1F1F1] shadow-[2px_2px_0px_#000000]">
          3D Studio Showcase · {activeDomain}
        </span>
        <span className="hidden sm:inline px-2.5 py-1 rounded-lg bg-[#9E202B] border-2 border-[#39393E] text-[#F1F1F1] shadow-[2px_2px_0px_#000000]">
          Drag to rotate
        </span>
      </div>

      {onSelectDomain && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 p-1.5 rounded-xl bg-[#141414]/95 border-2 border-[#39393E] shadow-[3px_3px_0px_#000000] max-w-[94%] overflow-x-auto">
          {SKILL_DOMAINS_3D.map((dom) => (
            <button
              key={dom}
              type="button"
              onClick={() => onSelectDomain(dom)}
              className={`px-3.5 py-1.5 text-xs rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDomain === dom
                  ? 'bg-[#9E202B] text-[#F1F1F1] border-2 border-[#39393E] font-extrabold'
                  : 'text-[#C5C5C9] border-2 border-transparent hover:bg-[#252529] font-semibold'
              }`}
            >
              {dom}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
