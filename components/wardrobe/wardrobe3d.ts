import type { GarmentType, HangerStyle } from "@prisma/client";

export interface RenderedHangerSprites {
  /** Layer 3: Rear hook tail + sculpted 3D hanger shoulders/bar (behind garment PNG) */
  backLayerUrl: string;
  /** Layer 5: Chrome swivel stem + upper hook arc wrapping OVER the rail (and trouser front clips) */
  frontHookUrl: string;
}

const spriteCache = new Map<string, RenderedHangerSprites>();
let cachedRailUrl: string | null = null;
let inflightPromise: Promise<void> | null = null;

function createWoodTexture(THREE: typeof import("three"), baseHex: string, grainHex: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 36; i++) {
      const y = (i / 36) * 128;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + Math.sin(i) * 5, 170, y - Math.cos(i) * 5, 256, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedMetalTexture(THREE: typeof import("three")) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#c8cacd";
    ctx.fillRect(0, 0, 512, 64);
    for (let y = 0; y < 64; y++) {
      const v = 180 + Math.floor(Math.sin(y * 1.7) * 20 + (y % 3) * 8);
      ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
      ctx.fillRect(0, y, 512, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStudioEnvironment(
  THREE: typeof import("three"),
  renderer: import("three").WebGLRenderer,
) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xeae8e3);

  // Overhead softbox panel for authentic metallic specular streak
  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  overhead.position.set(0, 5, 3);
  overhead.lookAt(0, 0, 0);
  envScene.add(overhead);

  // Warm side bounce light
  const sideWarm = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3e6, side: THREE.DoubleSide }),
  );
  sideWarm.position.set(-6, 1.5, 4);
  sideWarm.lookAt(0, 0, 0);
  envScene.add(sideWarm);

  // Dark contrast strip for crisp chrome reflection edge
  const darkFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: 0x2a2a2d, side: THREE.DoubleSide }),
  );
  darkFloor.position.set(0, -5, 1);
  darkFloor.lookAt(0, 0, 0);
  envScene.add(darkFloor);

  const renderTarget = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return renderTarget;
}

function addStudioLights(THREE: typeof import("three"), scene: import("three").Scene) {
  const ambient = new THREE.AmbientLight(0xffffff, 1.1);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.4);
  keyLight.position.set(2.5, 4.5, 4.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbe8ff, 1.15);
  rimLight.position.set(-3.5, 2.0, -2.5);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.75);
  fillLight.position.set(0, -2.5, 3.0);
  scene.add(fillLight);
}

function getHangerMaterial(
  THREE: typeof import("three"),
  style: HangerStyle,
  disposables: { dispose: () => void }[],
) {
  if (style === "WOODEN") {
    const tex = createWoodTexture(THREE, "#6d4628", "#3b210f");
    disposables.push(tex);
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 0.8,
    });
  }
  if (style === "DEFAULT") {
    return new THREE.MeshStandardMaterial({
      color: 0x35363a,
      roughness: 0.34,
      metalness: 0.48,
      envMapIntensity: 1.0,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: 0x1b1b1e,
    roughness: 0.38,
    metalness: 0.14,
    envMapIntensity: 0.9,
  });
}

function createShoulderBodyGeometry(
  THREE: typeof import("three"),
  halfSpan: number,
  drop: number,
) {
  // Smooth organic showroom hanger silhouette
  const shape = new THREE.Shape();
  shape.moveTo(-halfSpan, -drop);
  shape.bezierCurveTo(
    -halfSpan * 0.55,
    -drop * 0.42,
    -halfSpan * 0.22,
    -0.02,
    0,
    0.04,
  );
  shape.bezierCurveTo(
    halfSpan * 0.22,
    -0.02,
    halfSpan * 0.55,
    -drop * 0.42,
    halfSpan,
    -drop,
  );
  // Lower contoured edge
  shape.bezierCurveTo(
    halfSpan + 0.04,
    -drop - 0.11,
    halfSpan * 0.52,
    -drop * 0.56 - 0.1,
    0,
    -0.14,
  );
  shape.bezierCurveTo(
    -halfSpan * 0.52,
    -drop * 0.56 - 0.1,
    -halfSpan - 0.04,
    -drop - 0.11,
    -halfSpan,
    -drop,
  );

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.032,
    bevelSegments: 5,
    curveSegments: 24,
  });
  geo.center();
  return geo;
}

function createHookSplitGeometries(THREE: typeof import("three")) {
  // Coordinates aligned so the rail center sits at y = 0.72 in 3D space
  // Hook curls around the 0.13-radius rail at y = 0.72, z = 0
  const frontPoints = [
    new THREE.Vector3(0, 0.05, 0.02),
    new THREE.Vector3(0, 0.34, 0.03),
    new THREE.Vector3(0, 0.54, 0.12),
    new THREE.Vector3(0.03, 0.76, 0.17),
    new THREE.Vector3(0.11, 0.94, 0.06),
    new THREE.Vector3(0.02, 0.99, -0.05),
  ];
  const frontCurve = new THREE.CatmullRomCurve3(frontPoints);
  const frontGeo = new THREE.TubeGeometry(frontCurve, 36, 0.028, 14, false);

  const backPoints = [
    new THREE.Vector3(0.02, 0.99, -0.05),
    new THREE.Vector3(-0.1, 0.94, -0.14),
    new THREE.Vector3(-0.16, 0.78, -0.16),
    new THREE.Vector3(-0.13, 0.63, -0.13),
  ];
  const backCurve = new THREE.CatmullRomCurve3(backPoints);
  const backGeo = new THREE.TubeGeometry(backCurve, 24, 0.028, 14, false);

  const tipCap = new THREE.SphereGeometry(0.031, 12, 12);
  tipCap.translate(-0.13, 0.63, -0.13);

  return { frontGeo, backGeo, tipCap };
}

function renderOneVariant(
  THREE: typeof import("three"),
  renderer: import("three").WebGLRenderer,
  envTexture: import("three").Texture,
  garmentType: GarmentType,
  hangerStyle: HangerStyle,
  isActive: boolean,
): RenderedHangerSprites {
  const width = 460;
  const height = 280;
  renderer.setSize(width, height, false);

  const camera = new THREE.PerspectiveCamera(26, width / height, 0.1, 30);
  camera.position.set(0, 0.18, 4.9);
  camera.lookAt(0, 0.18, 0);

  const disposables: { dispose: () => void }[] = [];
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f3f5,
    metalness: 0.96,
    roughness: 0.14,
    envMapIntensity: 1.5,
  });
  const ferruleMat = new THREE.MeshStandardMaterial({
    color: isActive ? 0x1677ff : 0xa5a7ab,
    metalness: isActive ? 0.65 : 0.92,
    roughness: isActive ? 0.25 : 0.18,
    envMapIntensity: 1.3,
  });
  const bodyMat = getHangerMaterial(THREE, hangerStyle, disposables);
  disposables.push(chromeMat, ferruleMat, bodyMat);

  const { frontGeo, backGeo, tipCap } = createHookSplitGeometries(THREE);
  disposables.push(frontGeo, backGeo, tipCap);

  // ---- PASS 1: BACK LAYER (Layer 3: Rear hook tail + hanger shoulders / trouser bar) ----
  const backScene = new THREE.Scene();
  backScene.environment = envTexture;
  addStudioLights(THREE, backScene);

  const backHookMesh = new THREE.Mesh(backGeo, chromeMat);
  const backTipMesh = new THREE.Mesh(tipCap, chromeMat);
  backScene.add(backHookMesh, backTipMesh);

  if (garmentType === "TROUSERS") {
    const barGeo = new THREE.BoxGeometry(1.42, 0.14, 0.11);
    const barMesh = new THREE.Mesh(barGeo, bodyMat);
    barMesh.position.set(0, -0.02, -0.02);
    backScene.add(barMesh);
    disposables.push(barGeo);
  } else {
    const halfSpan =
      garmentType === "COMPRESSION" ? 0.86 : garmentType === "HOODIE" ? 1.02 : 0.94;
    const drop = garmentType === "COMPRESSION" ? 0.34 : 0.38;
    const shoulderGeo = createShoulderBodyGeometry(THREE, halfSpan, drop);
    const shoulderMesh = new THREE.Mesh(shoulderGeo, bodyMat);
    shoulderMesh.position.set(0, -0.22, -0.06);
    backScene.add(shoulderMesh);
    disposables.push(shoulderGeo);
  }

  renderer.clear();
  renderer.render(backScene, camera);
  const backLayerUrl = renderer.domElement.toDataURL("image/png");

  // ---- PASS 2: FRONT HOOK LAYER (Layer 5: Hook wrapping over rail + collar ferrule + trouser clips) ----
  const frontScene = new THREE.Scene();
  frontScene.environment = envTexture;
  addStudioLights(THREE, frontScene);

  const frontHookMesh = new THREE.Mesh(frontGeo, chromeMat);
  frontScene.add(frontHookMesh);

  const ferruleGeo = new THREE.CylinderGeometry(0.052, 0.06, 0.1, 20);
  const ferruleMesh = new THREE.Mesh(ferruleGeo, ferruleMat);
  ferruleMesh.position.set(0, 0.1, 0.02);
  frontScene.add(ferruleMesh);
  disposables.push(ferruleGeo);

  if (garmentType === "TROUSERS") {
    const clipGeo = new THREE.BoxGeometry(0.11, 0.2, 0.08);
    const padGeo = new THREE.BoxGeometry(0.12, 0.08, 0.1);
    const darkRubberMat = new THREE.MeshStandardMaterial({
      color: 0x161618,
      roughness: 0.78,
      metalness: 0.05,
    });
    disposables.push(clipGeo, padGeo, darkRubberMat);

    for (const xPos of [-0.38, 0.38]) {
      const clip = new THREE.Mesh(clipGeo, chromeMat);
      clip.position.set(xPos, -0.05, 0.06);
      const pad = new THREE.Mesh(padGeo, darkRubberMat);
      pad.position.set(xPos, -0.14, 0.06);
      frontScene.add(clip, pad);
    }
  }

  renderer.clear();
  renderer.render(frontScene, camera);
  const frontHookUrl = renderer.domElement.toDataURL("image/png");

  for (const item of disposables) {
    item.dispose();
  }

  return { backLayerUrl, frontHookUrl };
}

function renderRailTexture(
  THREE: typeof import("three"),
  renderer: import("three").WebGLRenderer,
  envTexture: import("three").Texture,
) {
  const width = 1024;
  const height = 44;
  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  scene.environment = envTexture;
  addStudioLights(THREE, scene);

  const camera = new THREE.OrthographicCamera(-5, 5, 0.22, -0.22, 0.1, 20);
  camera.position.set(0, 0, 5);

  const metalTex = createBrushedMetalTexture(THREE);
  const cylGeo = new THREE.CylinderGeometry(0.085, 0.085, 10.2, 32, 1, false);
  cylGeo.rotateZ(Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0xd8dade,
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });

  const rod = new THREE.Mesh(cylGeo, mat);
  scene.add(rod);

  renderer.clear();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");

  cylGeo.dispose();
  mat.dispose();
  metalTex.dispose();

  return url;
}

export async function ensureWardrobe3DSprites(
  variants: { garmentType: GarmentType; hangerStyle: HangerStyle; isActive: boolean }[],
): Promise<{
  sprites: Map<string, RenderedHangerSprites>;
  railUrl: string | null;
}> {
  if (typeof window === "undefined") {
    return { sprites: spriteCache, railUrl: cachedRailUrl };
  }

  const missing = variants.filter(
    (v) => !spriteCache.has(`${v.garmentType}:${v.hangerStyle}:${v.isActive}`),
  );
  if (missing.length === 0 && cachedRailUrl) {
    return { sprites: spriteCache, railUrl: cachedRailUrl };
  }

  if (inflightPromise) {
    await inflightPromise;
  }

  const stillMissing = variants.filter(
    (v) => !spriteCache.has(`${v.garmentType}:${v.hangerStyle}:${v.isActive}`),
  );
  if (stillMissing.length === 0 && cachedRailUrl) {
    return { sprites: spriteCache, railUrl: cachedRailUrl };
  }

  inflightPromise = (async () => {
    let renderer: import("three").WebGLRenderer | null = null;
    let envTarget: import("three").WebGLRenderTarget | null = null;
    try {
      const THREE = await import("three");
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      envTarget = buildStudioEnvironment(THREE, renderer);

      if (!cachedRailUrl) {
        cachedRailUrl = renderRailTexture(THREE, renderer, envTarget.texture);
      }

      for (const v of stillMissing) {
        const key = `${v.garmentType}:${v.hangerStyle}:${v.isActive}`;
        if (!spriteCache.has(key)) {
          spriteCache.set(
            key,
            renderOneVariant(
              THREE,
              renderer,
              envTarget.texture,
              v.garmentType,
              v.hangerStyle,
              v.isActive,
            ),
          );
        }
      }
    } catch {
      // Graceful fallback when WebGL is unavailable
    } finally {
      envTarget?.dispose();
      renderer?.dispose();
      inflightPromise = null;
    }
  })();

  await inflightPromise;
  return { sprites: spriteCache, railUrl: cachedRailUrl };
}
