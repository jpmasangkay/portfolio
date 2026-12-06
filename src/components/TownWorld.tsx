import { useEffect, useRef, useCallback } from "react";
import * as THREE from "three";
import type { BuildingId } from "@/data/portfolio-data";
import { mobileInput, consumeMobileInteract, setMobileDir } from "@/lib/mobile-input";
import {
  CAMERA_SMOOTH_RATE,
  WALK_CYCLE_RAD_PER_SEC,
  clampDeltaSec,
  computeOrthoFrustum,
  expDampingAlpha,
  findSafePosition,
  resolvePlayerStep,
  type ColliderBox,
  type WorldBounds,
} from "@/lib/town-physics";
import {
  TOWN_BUILDINGS_LAYOUT,
  type TownBuildingLayout,
} from "@/lib/town-buildings";
import {
  EXPANDED_WORLD_BOUNDS,
  ZONE_METADATA,
  detectPlayerZone,
  getGroundElevation,
  type ZoneId,
} from "@/lib/town-zones";
import { VILLAGERS, type VillagerDef } from "@/data/villagers";
import {
  SECRET_FINDS,
  WALKIN_BUILDINGS,
  type InteriorId,
  type SecretFindDef,
} from "@/lib/realm-progression";
import { computeDayNightState, type DayNightState } from "@/lib/day-night";
import {
  QUALITY_PROFILES,
  QualityMonitor,
  type QualityTier,
} from "@/lib/quality-tier";
import {
  batchStaticMeshes,
  markDynamicSubtree,
  markSharedDynamicMaterial,
} from "@/lib/static-batcher";
import {
  BUILDING_WORLD_LABELS,
  createWorldLabelSprite,
  type LabelSpriteResult,
} from "@/lib/world-labels";

export interface InteriorActionPrompt {
  id: string;
  label: string;
  emoji: string;
  actionType: "modal" | "exit";
  buildingId?: BuildingId;
}

interface TownWorldProps {
  onInteract: (buildingId: BuildingId) => void;
  onNearBuilding: (building: { id: BuildingId; name: string; emoji: string } | null) => void;
  onTalkVillager?: (villager: VillagerDef) => void;
  onNearVillager?: (villager: VillagerDef | null) => void;
  onNearSecret?: (secret: SecretFindDef | null) => void;
  onCollectSecret?: (secret: SecretFindDef) => void;
  onZoneChange?: (zone: ZoneId) => void;
  onPlayerPosChange?: (pos: { x: number; z: number }) => void;
  onInteriorChange?: (interior: InteriorId | null) => void;
  onNearInteriorAction?: (action: InteriorActionPrompt | null) => void;
  onTimeInfoChange?: (info: { label: DayNightState["label"]; emoji: string; raining: boolean }) => void;
  onFirstFrame?: () => void;
  onWebGLError?: (reason: string) => void;
  foundSecrets?: ReadonlySet<string>;
  cloakEquipped?: boolean;
  nightPinned?: boolean;
  lowGraphics?: boolean;
  exitInteriorSignal?: number;
  modalOpen: boolean;
  paused?: boolean;
}

type BuildingDef = TownBuildingLayout;
const BUILDINGS: BuildingDef[] = TOWN_BUILDINGS_LAYOUT;

const INTERACT_DISTANCE = 4.5;
const VILLAGER_INTERACT_DISTANCE = 2.6;
const SECRET_INTERACT_DISTANCE = 2.4;
const PIXEL_SCALE = 3; // render at 1/3 resolution for pixel art
const DAY_CYCLE_DURATION_SEC = 180;

const TAVERN_INTERIOR_BOUNDS: WorldBounds = {
  minX: -3.9,
  maxX: 3.9,
  minZ: 68.9,
  maxZ: 75.0,
};
const WIZARD_INTERIOR_BOUNDS: WorldBounds = {
  minX: 28.1,
  maxX: 35.9,
  minZ: 68.9,
  maxZ: 75.0,
};

const TownWorld = ({
  onInteract,
  onNearBuilding,
  onTalkVillager,
  onNearVillager,
  onNearSecret,
  onCollectSecret,
  onZoneChange,
  onPlayerPosChange,
  onInteriorChange,
  onNearInteriorAction,
  onTimeInfoChange,
  onFirstFrame,
  onWebGLError,
  foundSecrets,
  cloakEquipped = false,
  nightPinned = true,
  lowGraphics = false,
  exitInteriorSignal = 0,
  modalOpen,
  paused = false,
}: TownWorldProps) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const playerPosRef = useRef(new THREE.Vector3(0, 0, 8.0));
  const nearBuildingRef = useRef<BuildingDef | null>(null);
  const nearVillagerRef = useRef<VillagerDef | null>(null);
  const nearSecretRef = useRef<SecretFindDef | null>(null);
  const nearInteriorActionRef = useRef<InteriorActionPrompt | null>(null);
  const currentZoneRef = useRef<ZoneId>("town");
  const currentInteriorRef = useRef<InteriorId | null>(null);
  const savedOutdoorPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 8.0 });
  const exitRequestFnRef = useRef<(() => void) | null>(null);
  const enterInteriorFnRef = useRef<((id: InteriorId) => void) | null>(null);
  const syncQualityFnRef = useRef<((low: boolean) => void) | null>(null);
  const suppressQualityFnRef = useRef<((seconds: number) => void) | null>(null);
  const syncLoopFnRef = useRef<(() => void) | null>(null);
  const animFrameRef = useRef<number>(0);
  const modalOpenRef = useRef(modalOpen || paused);
  const pausedRef = useRef(paused);
  const cloakEquippedRef = useRef(cloakEquipped);
  const nightPinnedRef = useRef(nightPinned);
  const lowGraphicsRef = useRef(lowGraphics);
  const foundSecretsRef = useRef<ReadonlySet<string>>(foundSecrets ?? new Set());
  const onPlayerPosChangeRef = useRef(onPlayerPosChange);
  const onTalkVillagerRef = useRef(onTalkVillager);
  const onNearVillagerRef = useRef(onNearVillager);
  const onNearSecretRef = useRef(onNearSecret);
  const onCollectSecretRef = useRef(onCollectSecret);
  const onZoneChangeRef = useRef(onZoneChange);
  const onInteriorChangeRef = useRef(onInteriorChange);
  const onNearInteriorActionRef = useRef(onNearInteriorAction);
  const onTimeInfoChangeRef = useRef(onTimeInfoChange);
  const onFirstFrameRef = useRef(onFirstFrame);
  const onWebGLErrorRef = useRef(onWebGLError);
  const onInteractRef = useRef(onInteract);

  useEffect(() => {
    onPlayerPosChangeRef.current = onPlayerPosChange;
    onTalkVillagerRef.current = onTalkVillager;
    onNearVillagerRef.current = onNearVillager;
    onNearSecretRef.current = onNearSecret;
    onCollectSecretRef.current = onCollectSecret;
    onZoneChangeRef.current = onZoneChange;
    onInteriorChangeRef.current = onInteriorChange;
    onNearInteriorActionRef.current = onNearInteriorAction;
    onTimeInfoChangeRef.current = onTimeInfoChange;
    onFirstFrameRef.current = onFirstFrame;
    onWebGLErrorRef.current = onWebGLError;
    onInteractRef.current = onInteract;
  }, [
    onPlayerPosChange,
    onTalkVillager,
    onNearVillager,
    onNearSecret,
    onCollectSecret,
    onZoneChange,
    onInteriorChange,
    onNearInteriorAction,
    onTimeInfoChange,
    onFirstFrame,
    onWebGLError,
    onInteract,
  ]);

  useEffect(() => {
    cloakEquippedRef.current = cloakEquipped;
  }, [cloakEquipped]);

  useEffect(() => {
    nightPinnedRef.current = nightPinned;
  }, [nightPinned]);

  useEffect(() => {
    lowGraphicsRef.current = lowGraphics;
    syncQualityFnRef.current?.(lowGraphics);
  }, [lowGraphics]);

  useEffect(() => {
    if (foundSecrets) {
      foundSecretsRef.current = foundSecrets;
    }
  }, [foundSecrets]);

  useEffect(() => {
    if (exitInteriorSignal > 0 && currentInteriorRef.current !== null) {
      exitRequestFnRef.current?.();
    }
  }, [exitInteriorSignal]);

  // Keep modalOpen / paused ref in sync, release held inputs, pause RAF loop, and suppress quality monitor on resume
  useEffect(() => {
    const nextSuspended = modalOpen || paused;
    const wasSuspended = modalOpenRef.current;
    modalOpenRef.current = nextSuspended;
    pausedRef.current = paused;
    if (nextSuspended) {
      keysRef.current.clear();
      setMobileDir(0, 0);
    } else if (wasSuspended) {
      suppressQualityFnRef.current?.(0.8);
    }
    syncLoopFnRef.current?.();
  }, [modalOpen, paused]);

  const handleInteract = useCallback(() => {
    if (modalOpenRef.current) return;
    if (currentInteriorRef.current !== null) {
      const action = nearInteriorActionRef.current;
      if (action?.actionType === "exit") {
        exitRequestFnRef.current?.();
        return;
      }
      if (action?.actionType === "modal" && action.buildingId) {
        onInteract(action.buildingId);
        return;
      }
      // Fallback: interacting anywhere inside room inspects the room's showcase modal
      onInteract(currentInteriorRef.current);
      return;
    }
    const nearSecret = nearSecretRef.current;
    if (nearSecret && !foundSecretsRef.current.has(nearSecret.id)) {
      onCollectSecretRef.current?.(nearSecret);
      nearSecretRef.current = null;
      onNearSecretRef.current?.(null);
      return;
    }
    const nearNpc = nearVillagerRef.current;
    const nearBld = nearBuildingRef.current;
    if (nearNpc) {
      onTalkVillagerRef.current?.(nearNpc);
      return;
    }
    if (nearBld) {
      if (WALKIN_BUILDINGS.has(nearBld.id) && enterInteriorFnRef.current) {
        enterInteriorFnRef.current(nearBld.id as InteriorId);
        return;
      }
      onInteract(nearBld.id);
    }
  }, [onInteract]);

  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;

    let disposed = false;
    const cleanups: Array<() => void> = [];
    const yieldFrame = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    const yieldTask = () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    const setSplashProgress = (fraction: number) => {
      const fill = document.getElementById("boot-splash-fill");
      if (fill) {
        fill.style.transform = `scaleX(${fraction})`;
      }
    };

    const initRealm = async () => {
      // Wait for two animation frames so the lightweight HTML/CSS title card
      // completes first paint before Three.js allocates or compiles shaders.
      await yieldFrame();
      if (disposed) return;
      await yieldFrame();
      if (disposed) return;
      setSplashProgress(0.24);

      // ====== RENDERER (low res for pixel art) ======
      const renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: "high-performance",
      });
      // Skip synchronous shader infoLog queries in production builds to avoid main-thread stalls.
      renderer.debug.checkShaderErrors = !import.meta.env.PROD;
      const initW = Math.max(1, container.clientWidth || window.innerWidth);
      const initH = Math.max(1, container.clientHeight || window.innerHeight);
      const pixelW = Math.max(160, Math.floor(initW / PIXEL_SCALE));
      const pixelH = Math.max(120, Math.floor(initH / PIXEL_SCALE));
      renderer.setSize(initW, initH);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.BasicShadowMap; // hard pixel shadows
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.autoClear = false;
      renderer.domElement.style.imageRendering = "pixelated";
      container.appendChild(renderer.domElement);

      // Render target for pixel art look (use HalfFloat when supported to prevent 8-bit linear black-crush)
      const useHalfFloat =
        renderer.capabilities.isWebGL2 &&
        Boolean(renderer.extensions.get("EXT_color_buffer_float") || renderer.extensions.get("EXT_color_buffer_half_float"));
      const renderTarget = new THREE.WebGLRenderTarget(pixelW, pixelH, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
      });

      // Screen quad to display pixelated render
      const screenScene = new THREE.Scene();
      const screenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const screenMat = new THREE.MeshBasicMaterial({ map: renderTarget.texture });
      const screenQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), screenMat);
      screenScene.add(screenQuad);

      // Full-resolution overlay scene for razor-sharp floating building labels & walk target
      const labelScene = new THREE.Scene();
      const outdoorLabelsGroup = new THREE.Group();
      const tavernLabelsGroup = new THREE.Group();
      const wizardLabelsGroup = new THREE.Group();
      tavernLabelsGroup.visible = false;
      wizardLabelsGroup.visible = false;
      labelScene.add(outdoorLabelsGroup, tavernLabelsGroup, wizardLabelsGroup);

      // ====== SCENE ======
      const scene = new THREE.Scene();

      // Register baseline GPU disposal immediately so aborting mid-build never leaks
      cleanups.push(() => {
        const disposedGeos = new Set<THREE.BufferGeometry>();
        const disposedMats = new Set<THREE.Material>();
        const disposeMat = (m: THREE.Material) => {
          if (disposedMats.has(m)) return;
          disposedMats.add(m);
          for (const val of Object.values(m)) {
            if (val && typeof val === "object" && "isTexture" in val && val.isTexture) {
              (val as THREE.Texture).dispose();
            }
          }
          m.dispose();
        };
        const disposeRoot = (root: THREE.Object3D) => {
          root.traverse((obj) => {
            if ("geometry" in obj && obj.geometry && typeof (obj.geometry as THREE.BufferGeometry).dispose === "function") {
              const geo = obj.geometry as THREE.BufferGeometry;
              if (!disposedGeos.has(geo)) {
                disposedGeos.add(geo);
                geo.dispose();
              }
            }
            if ("material" in obj && obj.material) {
              const mat = obj.material;
              if (Array.isArray(mat)) mat.forEach(disposeMat);
              else disposeMat(mat as THREE.Material);
            }
          });
        };
        disposeRoot(scene);
        disposeRoot(labelScene);
        screenQuad.geometry.dispose();
        screenMat.dispose();
        renderTarget.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
        renderer.dispose();
      });
    scene.background = new THREE.Color(0x161b36);
    scene.fog = new THREE.Fog(0x161b36, 30, 56);

    // ====== CAMERA (isometric with portrait scaling & opening sweep) ======
    const frustum = computeOrthoFrustum(initW, initH, 12);
    const camera = new THREE.OrthographicCamera(
      frustum.left, frustum.right,
      frustum.top, frustum.bottom,
      0.1, 150
    );
    const reducedMotionMq =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reducedMotionActive = Boolean(reducedMotionMq?.matches);
    const SWEEP_DURATION = 1.9;
    let sweepElapsed = reducedMotionActive ? SWEEP_DURATION : 0;
    let sweepDone = reducedMotionActive;
    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotionActive = ev.matches;
      if (reducedMotionActive) {
        sweepDone = true;
      }
    };
    if (reducedMotionMq) {
      if (typeof reducedMotionMq.addEventListener === "function") {
        reducedMotionMq.addEventListener("change", onReducedMotionChange);
        cleanups.push(() => reducedMotionMq.removeEventListener("change", onReducedMotionChange));
      } else if (typeof reducedMotionMq.addListener === "function") {
        reducedMotionMq.addListener(onReducedMotionChange);
        cleanups.push(() => reducedMotionMq.removeListener(onReducedMotionChange));
      }
    }
    const sweepStartTarget = new THREE.Vector3(0, 0, -4);
    const sweepStartOffset = new THREE.Vector3(18, 22, 15);
    const followOffset = new THREE.Vector3(15, 18, 15);
    const camLookTarget = new THREE.Vector3(
      sweepDone ? playerPosRef.current.x : sweepStartTarget.x,
      0,
      sweepDone ? playerPosRef.current.z : sweepStartTarget.z
    );
    camera.position.set(
      camLookTarget.x + (sweepDone ? followOffset.x : sweepStartOffset.x),
      sweepDone ? followOffset.y : sweepStartOffset.y,
      camLookTarget.z + (sweepDone ? followOffset.z : sweepStartOffset.z)
    );
    camera.lookAt(camLookTarget);

    // ====== MATERIALS ======
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x3b5033 });
    const pathMat = new THREE.MeshLambertMaterial({ color: 0x8a7a68 });
    const waterMat = new THREE.MeshLambertMaterial({ color: 0x3366cc, transparent: true, opacity: 0.7 });

    // ====== GROUND (seamless horizon terrain + blended biome floors) ======
    const outerMeadow = new THREE.Mesh(
      new THREE.BoxGeometry(260, 0.5, 260),
      new THREE.MeshLambertMaterial({ color: 0x2b4129 })
    );
    outerMeadow.position.y = -0.28;
    outerMeadow.receiveShadow = true;
    scene.add(outerMeadow);

    // Base dark earth terrace (blends cleanly with outerMeadow with zero hard slab seam)
    const groundBase = new THREE.Mesh(
      new THREE.BoxGeometry(160, 0.45, 160),
      new THREE.MeshLambertMaterial({ color: 0x2b4129 })
    );
    groundBase.position.y = -0.25;
    groundBase.receiveShadow = true;
    scene.add(groundBase);
    // Main town courtyard grass layer
    const ground = new THREE.Mesh(new THREE.BoxGeometry(40, 0.48, 38), groundMat);
    ground.position.set(0, -0.24, 1);
    ground.receiveShadow = true;
    scene.add(ground);

    // Zone 1 Ground: Whispering Forest (West — wide seamless canopy floor)
    const forestFloor = new THREE.Mesh(
      new THREE.BoxGeometry(90, 0.46, 180),
      new THREE.MeshLambertMaterial({ color: 0x27402a })
    );
    forestFloor.position.set(-63, -0.235, -4);
    forestFloor.receiveShadow = true;
    scene.add(forestFloor);

    // Zone 2 Ground: Moonlit Lakeside Shore (East — wide seamless shore floor)
    const shoreFloor = new THREE.Mesh(
      new THREE.BoxGeometry(90, 0.46, 180),
      new THREE.MeshLambertMaterial({ color: 0x2f4830 })
    );
    shoreFloor.position.set(63, -0.235, -4);
    shoreFloor.receiveShadow = true;
    scene.add(shoreFloor);

    // Zone 3 Ground: Ruined Hilltop Stepped Staircase + Rocky Cliff Face + Mossy Plateau (North)
    const hillMat = new THREE.MeshLambertMaterial({ color: 0x585c6e });
    const cliffFaceMat = new THREE.MeshLambertMaterial({ color: 0x4b4f60 });
    for (let stepIdx = 0; stepIdx < 4; stepIdx++) {
      const stepY = (stepIdx + 1) * 0.15;
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.08), hillMat);
      stepMesh.position.set(0, stepY - 0.08, -19 - stepIdx);
      stepMesh.receiveShadow = true;
      scene.add(stepMesh);
      // Flanking stepped stone staircase balustrades
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.38, stepY + 0.32, 1.08), cliffFaceMat);
        rail.position.set(side * 2.38, (stepY + 0.32) / 2 - 0.05, -19 - stepIdx);
        rail.castShadow = true;
        scene.add(rail);
      }
    }
    // Rocky stone cliff base aligned cleanly with northern perimeter (z in [-34.6, -22.2])
    const hilltopCliffBase = new THREE.Mesh(
      new THREE.BoxGeometry(26.4, 0.72, 12.4),
      cliffFaceMat
    );
    hilltopCliffBase.position.set(0, 0.24, -28.4);
    hilltopCliffBase.castShadow = true;
    hilltopCliffBase.receiveShadow = true;
    scene.add(hilltopCliffBase);
    // Vertical stone cliff buttresses along the front cliff face (z = -22.25)
    for (const bx of [-11.5, -8.5, -5.5, 5.5, 8.5, 11.5]) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 0.65), hillMat);
      buttress.position.set(bx, 0.27, -22.25);
      buttress.castShadow = true;
      scene.add(buttress);
    }
    // Grassy plateau top layer aligned to walkable bounds
    const hilltopPlateau = new THREE.Mesh(
      new THREE.BoxGeometry(25.6, 0.12, 11.6),
      new THREE.MeshLambertMaterial({ color: 0x374e37 })
    );
    hilltopPlateau.position.set(0, 0.56, -28.4);
    hilltopPlateau.receiveShadow = true;
    scene.add(hilltopPlateau);

    // Lighter grass patches (varied terrain, avoiding roads and building footprints)
    const lightGrassMat = new THREE.MeshLambertMaterial({ color: 0x455e3a });
    const darkGrassMat = new THREE.MeshLambertMaterial({ color: 0x2f4126 });
    for (let i = 0; i < 18; i++) {
      const gx = (Math.random() - 0.5) * 32;
      const gz = (Math.random() - 0.5) * 28;
      if (Math.abs(gx) < 4.5 && gz > -15 && gz < 18) continue;
      if (Math.abs(gz) < 4.5 && gx > -16 && gx < 16) continue;
      if (gx > 6 && gz > -12 && gz < 5) continue;
      const size = 1.4 + Math.random() * 2.2;
      const patch = new THREE.Mesh(
        new THREE.BoxGeometry(size, 0.015, size * (0.7 + Math.random() * 0.5)),
        i % 2 === 0 ? darkGrassMat : lightGrassMat
      );
      patch.position.set(gx, 0.008, gz);
      patch.rotation.y = Math.random() * Math.PI;
      scene.add(patch);
    }

    setSplashProgress(0.3);
    await yieldTask();
    if (disposed) return;

    // ====== PATHS (instanced cobblestones & border stones for fast draw calls) ======
    const cobblePalette = [
      new THREE.Color(0x8a7a68),
      new THREE.Color(0x7a6a58),
      new THREE.Color(0x9a8a78),
      new THREE.Color(0x6a5a48),
    ];
    const pathBaseMat = new THREE.MeshLambertMaterial({ color: 0x6a5a48 });
    const cobblePlacements: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const borderPlacements: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    const addCobblePath = (x: number, z: number, w: number, d: number) => {
      // Base path surface
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.08, d),
        pathBaseMat
      );
      base.position.set(x, 0.04, z);
      base.receiveShadow = true;
      scene.add(base);
      // Individual cobblestones collected for instancing
      const stoneSize = 0.35;
      const cols = Math.floor(w / stoneSize);
      const rows = Math.floor(d / stoneSize);
      for (let col = 0; col < cols; col++) {
        for (let row = 0; row < rows; row++) {
          const sx = x - w / 2 + col * stoneSize + stoneSize / 2 + (Math.random() - 0.5) * 0.05;
          const sz = z - d / 2 + row * stoneSize + stoneSize / 2 + (Math.random() - 0.5) * 0.05;
          const sSize = stoneSize * (0.7 + Math.random() * 0.25);
          dummy.position.set(sx, 0.08 + Math.random() * 0.01, sz);
          dummy.rotation.set(0, Math.random() * 0.5, 0);
          dummy.scale.set(sSize, 0.04 + Math.random() * 0.02, sSize);
          dummy.updateMatrix();
          cobblePlacements.push({
            matrix: dummy.matrix.clone(),
            color: cobblePalette[Math.floor(Math.random() * cobblePalette.length)],
          });
        }
      }
      // Path border stones
      for (let side = -1; side <= 1; side += 2) {
        if (w > d) {
          for (let bx = 0; bx < Math.floor(w / 0.6); bx++) {
            dummy.position.set(x - w / 2 + bx * 0.6 + 0.3, 0.08, z + side * (d / 2 + 0.05));
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(0.5, 0.06, 0.15);
            dummy.updateMatrix();
            borderPlacements.push(dummy.matrix.clone());
          }
        } else {
          for (let bz = 0; bz < Math.floor(d / 0.6); bz++) {
            dummy.position.set(x + side * (w / 2 + 0.05), 0.08, z - d / 2 + bz * 0.6 + 0.3);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(0.15, 0.06, 0.5);
            dummy.updateMatrix();
            borderPlacements.push(dummy.matrix.clone());
          }
        }
      }
    };
    // Main north-south avenue from South Gate approach (z=22) up to Wizard's Tower front plaza (z=-7.6)
    addCobblePath(0, 7.2, 3, 29.6);
    // North Gate stone walkway behind Wizard's Tower connecting to the Hilltop stairs (z=-18.5..-12.5)
    addCobblePath(0, -15.5, 3, 6.2);
    // Approaching road beyond south gate
    const outerRoadMat = new THREE.MeshLambertMaterial({ color: 0x625648 });
    const southRoadExt = new THREE.Mesh(new THREE.BoxGeometry(3, 0.08, 18), outerRoadMat);
    southRoadExt.position.set(0, -0.02, 31);
    southRoadExt.receiveShadow = true;
    scene.add(southRoadExt);
    // West Gate road to Town Center & Gallery entrance (x=-18 to x=6.2, stops cleanly at Gallery front)
    addCobblePath(-5.9, 0, 24.2, 3);
    // East Gate avenue (from East side of Gallery x=11.8 to East Gate x=18)
    addCobblePath(14.9, 0, 6.2, 3);
    // Southern promenade around The Gallery connecting Center road to East Gate avenue
    addCobblePath(8.8, 3.2, 11.2, 2.2);
    addCobblePath(13.3, 1.6, 2.2, 2.2);
    // Branch to tavern
    addCobblePath(-4.75, 8, 6.5, 3);
    // Branch to noticeboard
    addCobblePath(4.75, 8, 6.5, 3);
    // Continuous north walkway from East Gate avenue up to Town Exit doorstep (z=-8.5)
    addCobblePath(13.3, -4.4, 2.2, 10.6);
    addCobblePath(11.3, -8.4, 4.4, 2.2);

    // Scenic South Trailhead Timber Arch & Road Boundary at z=21.6 (replaces invisible mid-road stop)
    const trailArchMat = new THREE.MeshLambertMaterial({ color: 0x5c3e26 });
    const trailPostL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.6, 0.26), trailArchMat);
    trailPostL.position.set(-1.9, 1.3, 21.6);
    trailPostL.castShadow = true;
    scene.add(trailPostL);
    const trailPostR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.6, 0.26), trailArchMat);
    trailPostR.position.set(1.9, 1.3, 21.6);
    trailPostR.castShadow = true;
    scene.add(trailPostR);
    const trailBeam = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.26, 0.3), trailArchMat);
    trailBeam.position.set(0, 2.65, 21.6);
    trailBeam.castShadow = true;
    scene.add(trailBeam);
    // Low timber toll rail across south trailhead visually marking the realm edge
    const trailGateBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.12), trailArchMat);
    trailGateBar.position.set(0, 0.78, 21.6);
    scene.add(trailGateBar);

    // Extra loose road cobbles
    for (let i = 0; i < 30; i++) {
      const cx = (Math.random() - 0.5) * 2.5;
      const cz = -12 + Math.random() * 24;
      dummy.position.set(cx, 0.08, cz);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(0.3 + Math.random() * 0.2, 0.05, 0.3 + Math.random() * 0.2);
      dummy.updateMatrix();
      cobblePlacements.push({ matrix: dummy.matrix.clone(), color: cobblePalette[3] });
    }
    for (let i = 0; i < 20; i++) {
      const cx = -10 + Math.random() * 20;
      const cz = (Math.random() - 0.5) * 2.5;
      dummy.position.set(cx, 0.08, cz);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(0.3 + Math.random() * 0.2, 0.05, 0.3 + Math.random() * 0.2);
      dummy.updateMatrix();
      cobblePlacements.push({ matrix: dummy.matrix.clone(), color: cobblePalette[3] });
    }

    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cobbleInstMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const cobbleInstMesh = new THREE.InstancedMesh(unitBoxGeo, cobbleInstMat, cobblePlacements.length);
    cobbleInstMesh.receiveShadow = true;
    cobblePlacements.forEach((p, idx) => {
      cobbleInstMesh.setMatrixAt(idx, p.matrix);
      cobbleInstMesh.setColorAt(idx, p.color);
    });
    cobbleInstMesh.instanceMatrix.needsUpdate = true;
    if (cobbleInstMesh.instanceColor) cobbleInstMesh.instanceColor.needsUpdate = true;
    scene.add(cobbleInstMesh);

    const borderInstMat = new THREE.MeshLambertMaterial({ color: 0x5a5045 });
    const borderInstMesh = new THREE.InstancedMesh(unitBoxGeo, borderInstMat, borderPlacements.length);
    borderPlacements.forEach((m, idx) => borderInstMesh.setMatrixAt(idx, m));
    borderInstMesh.instanceMatrix.needsUpdate = true;
    scene.add(borderInstMesh);

    await yieldTask();
    if (disposed) return;

    // ====== POND (detailed) ======
    // Pond bed (darker earth)
    const pondBed = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.5, 0.1, 12),
      new THREE.MeshLambertMaterial({ color: 0x2a3a20 })
    );
    pondBed.position.set(5, 0.02, -5);
    scene.add(pondBed);
    // Main water
    const pond = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.2, 12), waterMat);
    pond.position.set(5, 0.12, -5);
    scene.add(pond);
    // Pond rim stones
    const rimMat = new THREE.MeshLambertMaterial({ color: 0x5a5a5a });
    for (let ri = 0; ri < 16; ri++) {
      const angle = (ri / 16) * Math.PI * 2;
      const rimStone = new THREE.Mesh(
        new THREE.BoxGeometry(0.4 + Math.random() * 0.15, 0.15, 0.25),
        rimMat
      );
      rimStone.position.set(
        5 + Math.cos(angle) * 2.1,
        0.08,
        -5 + Math.sin(angle) * 2.1
      );
      rimStone.rotation.y = angle + Math.PI / 2;
      scene.add(rimStone);
    }
    // Lily pads
    const lilyMat = new THREE.MeshLambertMaterial({ color: 0x3a6a28 });
    for (let li = 0; li < 5; li++) {
      const la = Math.random() * Math.PI * 2;
      const lr = Math.random() * 1.3;
      const lily = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.02, 6),
        lilyMat
      );
      lily.position.set(5 + Math.cos(la) * lr, 0.22, -5 + Math.sin(la) * lr);
      scene.add(lily);
      // Tiny flower on some
      if (Math.random() > 0.5) {
        const lilyFlower = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.06, 0.08),
          new THREE.MeshLambertMaterial({ color: [0xff88aa, 0xffffff, 0xffcc66][Math.floor(Math.random() * 3)] })
        );
        lilyFlower.position.set(5 + Math.cos(la) * lr, 0.25, -5 + Math.sin(la) * lr);
        scene.add(lilyFlower);
      }
    }
    // Cattails / reeds at pond edge
    const reedMat = new THREE.MeshLambertMaterial({ color: 0x4a6a30 });
    const reedTopMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    for (let ri = 0; ri < 6; ri++) {
      const ra = Math.PI * 0.3 + ri * 0.4;
      const rx = 5 + Math.cos(ra) * 2.2;
      const rz = -5 + Math.sin(ra) * 2.2;
      // Stem
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.8 + Math.random() * 0.4, 0.04), reedMat);
      stem.position.set(rx, 0.5, rz);
      scene.add(stem);
      // Top bulb
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.06), reedTopMat);
      bulb.position.set(rx, 0.9 + Math.random() * 0.2, rz);
      scene.add(bulb);
    }

    // ====== WILDFLOWER CLUSTERS (instanced stems & blossoms) ======
    const flowerColors = [0xff5577, 0xffaa44, 0xff66aa, 0xaa66ff, 0xffff66, 0x66aaff, 0xff8844];
    const flowerStemMatrices: THREE.Matrix4[] = [];
    const flowerHeadData: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    for (let fc = 0; fc < 20; fc++) {
      const fx = (Math.random() - 0.5) * 38;
      const fz = (Math.random() - 0.5) * 38;
      if (Math.abs(fx) < 3 && fz > -14 && fz < 18) continue;
      if (Math.abs(fz) < 3 && fx > -14 && fx < 14) continue;
      const clusterColor = new THREE.Color(flowerColors[Math.floor(Math.random() * flowerColors.length)]);
      for (let fi = 0; fi < 3 + Math.floor(Math.random() * 4); fi++) {
        const ffx = fx + (Math.random() - 0.5) * 0.8;
        const ffz = fz + (Math.random() - 0.5) * 0.8;
        const stemH = 0.15 + Math.random() * 0.1;
        dummy.position.set(ffx, 0.1, ffz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.03, stemH, 0.03);
        dummy.updateMatrix();
        flowerStemMatrices.push(dummy.matrix.clone());

        dummy.position.set(ffx, 0.2 + Math.random() * 0.05, ffz);
        dummy.scale.set(0.07, 0.07, 0.07);
        dummy.updateMatrix();
        flowerHeadData.push({ matrix: dummy.matrix.clone(), color: clusterColor });
      }
    }
    if (flowerStemMatrices.length > 0) {
      const stemInst = new THREE.InstancedMesh(
        unitBoxGeo,
        new THREE.MeshLambertMaterial({ color: 0x4a7a38 }),
        flowerStemMatrices.length
      );
      flowerStemMatrices.forEach((m, idx) => stemInst.setMatrixAt(idx, m));
      stemInst.instanceMatrix.needsUpdate = true;
      scene.add(stemInst);

      const headInst = new THREE.InstancedMesh(
        unitBoxGeo,
        new THREE.MeshLambertMaterial({ color: 0xffffff }),
        flowerHeadData.length
      );
      flowerHeadData.forEach((f, idx) => {
        headInst.setMatrixAt(idx, f.matrix);
        headInst.setColorAt(idx, f.color);
      });
      headInst.instanceMatrix.needsUpdate = true;
      if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
      scene.add(headInst);
    }

    // ====== GARDEN PLOTS (vegetable rows near tavern) ======
    const gardenSoilMat = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
    const gardenGreenMats = [
      new THREE.MeshLambertMaterial({ color: 0x4a8a30 }),
      new THREE.MeshLambertMaterial({ color: 0x3a7a28 }),
      new THREE.MeshLambertMaterial({ color: 0x5a9a3a }),
    ];
    // Garden bed
    const gardenBed = new THREE.Mesh(new THREE.BoxGeometry(3, 0.08, 2), gardenSoilMat);
    gardenBed.position.set(-13, 0.04, 5);
    scene.add(gardenBed);
    // Garden border
    const gardenBorderMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    for (let gb = 0; gb < 4; gb++) {
      const isH = gb < 2;
      const gBorder = new THREE.Mesh(
        new THREE.BoxGeometry(isH ? 3.2 : 0.1, 0.15, isH ? 0.1 : 2.2),
        gardenBorderMat
      );
      gBorder.position.set(
        -13 + (isH ? 0 : (gb === 2 ? -1.55 : 1.55)),
        0.08,
        5 + (isH ? (gb === 0 ? -1.05 : 1.05) : 0)
      );
      scene.add(gBorder);
    }
    // Vegetable rows
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        const veg = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.08 + Math.random() * 0.08, 0.12),
          gardenGreenMats[Math.floor(Math.random() * gardenGreenMats.length)]
        );
        veg.position.set(-14.2 + col * 0.45, 0.12, 4.2 + row * 0.5);
        scene.add(veg);
      }
    }

    // ====== COLLIDERS & FENCE LINES ======
    const colliders: ColliderBox[] = [];
    const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, label: string) => {
      colliders.push({ minX, maxX, minZ, maxZ, label });
    };
    // Solid stair balustrades so players cannot walk sideways off the Hilltop steps
    addCollider(-2.65, -2.15, -22.6, -18.4, "hill-stair-rail-w");
    addCollider(2.15, 2.65, -22.6, -18.4, "hill-stair-rail-e");

    const fenceMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
    const addFence = (x1: number, z1: number, x2: number, z2: number, count: number) => {
      const dx = (x2 - x1) / count;
      const dz = (z2 - z1) / count;
      for (let i = 0; i <= count; i++) {
        // Post
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), fenceMat);
        post.position.set(x1 + dx * i, 0.3, z1 + dz * i);
        scene.add(post);
      }
      // Rails
      const len = Math.sqrt((x2 - x1) ** 2 + (z2 - z1) ** 2);
      const angle = Math.atan2(x2 - x1, z2 - z1);
      for (let r = 0; r < 2; r++) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, len), fenceMat);
        rail.position.set((x1 + x2) / 2, 0.2 + r * 0.2, (z1 + z2) / 2);
        rail.rotation.y = angle;
        scene.add(rail);
      }
      addCollider(
        Math.min(x1, x2) - 0.14,
        Math.max(x1, x2) + 0.14,
        Math.min(z1, z2) - 0.14,
        Math.max(z1, z2) + 0.14,
        "fence"
      );
    };
    // Fence around garden
    addFence(-14.6, 3.8, -14.6, 6.2, 4);
    addFence(-11.4, 3.8, -11.4, 6.2, 4);
    addFence(-14.6, 3.8, -11.4, 3.8, 5);
    // Fence near exit
    addFence(10, -13, 15, -13, 6);
    // Fence near pond
    addFence(7.5, -3, 7.5, -7, 5);

    setSplashProgress(0.36);
    await yieldTask();
    if (disposed) return;

    // ====== BUILD BUILDINGS ======
    const clickableBuildingMeshes: THREE.Object3D[] = [];
    const buildingLabelMap = new Map<BuildingId, LabelSpriteResult>();
    const beacons: { mesh: THREE.Mesh; glow: THREE.Mesh; baseY: number }[] = [];

    for (let bIdx = 0; bIdx < BUILDINGS.length; bIdx++) {
      const b = BUILDINGS[bIdx];
      const group = new THREE.Group();
      const wallMat = new THREE.MeshLambertMaterial({ color: b.wallColor });
      const roofMaterial = new THREE.MeshLambertMaterial({ color: b.roofColor });
      const isOpenGate = b.id === "gate";

      // Main body (Town Gate uses two side piers + overhead bridge to leave a walkable archway)
      if (isOpenGate) {
        const pierW = 1.35;
        const pierOffsetX = b.w / 2 - pierW / 2;
        for (const side of [-1, 1]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(pierW, b.h, b.d), wallMat);
          pier.position.set(side * pierOffsetX, b.h / 2, 0);
          pier.castShadow = true;
          pier.receiveShadow = true;
          group.add(pier);
        }
        const upperWall = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h * 0.44, b.d), wallMat);
        upperWall.position.set(0, b.h * 0.78, 0);
        upperWall.castShadow = true;
        upperWall.receiveShadow = true;
        group.add(upperWall);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat);
        body.position.y = b.h / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);
      }

      // Roof: Open Town Gate uses a crenellated stone battlement deck between the flanking guard towers;
      // other buildings use a proportionally scaled pyramid roof with finial crest
      if (isOpenGate) {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(b.w + 0.3, 0.2, b.d + 0.3),
          new THREE.MeshLambertMaterial({ color: 0x585068 })
        );
        deck.position.y = b.h + 0.1;
        deck.castShadow = true;
        group.add(deck);
        for (const mz of [-b.d / 2 - 0.02, b.d / 2 + 0.02]) {
          for (const mx of [-1.8, -0.9, 0, 0.9, 1.8]) {
            const merlon = new THREE.Mesh(
              new THREE.BoxGeometry(0.46, 0.44, 0.28),
              wallMat
            );
            merlon.position.set(mx, b.h + 0.42, mz);
            merlon.castShadow = true;
            group.add(merlon);
          }
        }
      } else {
        const maxSpan = Math.max(b.w, b.d);
        const roofGeo = new THREE.ConeGeometry(maxSpan * 0.72, b.roofH, 4);
        const roof = new THREE.Mesh(roofGeo, roofMaterial);
        roof.position.y = b.h + b.roofH / 2;
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(b.w / maxSpan, 1, b.d / maxSpan);
        roof.castShadow = true;
        group.add(roof);

        const finial = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.28, 0.2),
          new THREE.MeshLambertMaterial({ color: 0xc89a3e })
        );
        finial.position.y = b.h + b.roofH + 0.08;
        group.add(finial);
      }

      // Windows (emissive yellow blocks)
      if (b.hasWindows) {
        const winMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
        const winSize = 0.6;
        const winGeo = new THREE.BoxGeometry(winSize, winSize, 0.1);

        // Front windows
        for (let wx = -1; wx <= 1; wx += 2) {
          const win = new THREE.Mesh(winGeo, winMat);
          win.position.set(wx * (b.w * 0.25), b.h * 0.55, b.d / 2 + 0.06);
          group.add(win);
        }
        // Side windows
        const sideWinGeo = new THREE.BoxGeometry(0.1, winSize, winSize);
        const winR = new THREE.Mesh(sideWinGeo, winMat);
        winR.position.set(b.w / 2 + 0.06, b.h * 0.55, 0);
        group.add(winR);
        const winL = new THREE.Mesh(sideWinGeo, winMat);
        winL.position.set(-b.w / 2 - 0.06, b.h * 0.55, 0);
        group.add(winL);
      }

      // Door (dark rectangle on front) — omitted for open gate archway
      if (!isOpenGate) {
        const doorMat = new THREE.MeshLambertMaterial({ color: 0x2a1a10 });
        const doorGeo = new THREE.BoxGeometry(b.w * 0.25, b.h * 0.45, 0.15);
        const door = new THREE.Mesh(doorGeo, doorMat);
        door.position.set(0, b.h * 0.22, b.d / 2 + 0.08);
        group.add(door);
      }

      // Chimney for tavern and forge
      if (b.id === "tavern" || b.id === "forge") {
        const chimneyMat = new THREE.MeshLambertMaterial({ color: 0x3a3030 });
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2, 0.6), chimneyMat);
        chimney.position.set(b.w * 0.3, b.h + b.roofH * 0.6, -b.d * 0.2);
        chimney.castShadow = true;
        group.add(chimney);
      }

      // ---- TIMBER FRAMING (half-timbered style) ----
      const timberMat = new THREE.MeshLambertMaterial({ color: 0x3a2a18 });
      if (b.hasWindows || isOpenGate) {
        // Horizontal beams (skip lower crossbar across open gate archway)
        for (let ty = isOpenGate ? 1 : 0; ty <= 1; ty++) {
          const hBeam = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.1, 0.1, 0.12), timberMat);
          hBeam.position.set(0, b.h * (0.35 + ty * 0.4), b.d / 2 + 0.06);
          group.add(hBeam);
          // Back side
          const hBeamB = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.1, 0.1, 0.12), timberMat);
          hBeamB.position.set(0, b.h * (0.35 + ty * 0.4), -b.d / 2 - 0.06);
          group.add(hBeamB);
        }
        // Vertical corner beams
        for (let cx = -1; cx <= 1; cx += 2) {
          const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.1, b.h, 0.12), timberMat);
          vBeam.position.set(cx * b.w / 2, b.h / 2, b.d / 2 + 0.06);
          group.add(vBeam);
          const vBeamB = new THREE.Mesh(new THREE.BoxGeometry(0.1, b.h, 0.12), timberMat);
          vBeamB.position.set(cx * b.w / 2, b.h / 2, -b.d / 2 - 0.06);
          group.add(vBeamB);
        }
        // Side vertical beams
        for (let cz = -1; cz <= 1; cz += 2) {
          const sBeam = new THREE.Mesh(new THREE.BoxGeometry(0.12, b.h, 0.1), timberMat);
          sBeam.position.set(b.w / 2 + 0.06, b.h / 2, cz * b.d * 0.3);
          group.add(sBeam);
          const sBeam2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, b.h, 0.1), timberMat);
          sBeam2.position.set(-b.w / 2 - 0.06, b.h / 2, cz * b.d * 0.3);
          group.add(sBeam2);
        }
      }

      // ---- WINDOW SHUTTERS ----
      if (b.hasWindows) {
        const shutterMat = new THREE.MeshLambertMaterial({ color: 0x2a4a2a });
        const winSize = 0.6;
        // Front window shutters
        for (let wx = -1; wx <= 1; wx += 2) {
          for (let sx = -1; sx <= 1; sx += 2) {
            const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.18, winSize + 0.08, 0.05), shutterMat);
            shutter.position.set(wx * (b.w * 0.25) + sx * 0.32, b.h * 0.55, b.d / 2 + 0.1);
            group.add(shutter);
          }
        }
      }

      // ---- DOOR FRAME & FOUNDATION & STEP ----
      const frameMat = new THREE.MeshLambertMaterial({ color: 0x3a2a18 });
      if (!isOpenGate) {
        // Lintel
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.32, 0.08, 0.18), frameMat);
        lintel.position.set(0, b.h * 0.45, b.d / 2 + 0.1);
        group.add(lintel);
        // Door frame sides
        for (let ds = -1; ds <= 1; ds += 2) {
          const dFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, b.h * 0.45, 0.18), frameMat);
          dFrame.position.set(ds * b.w * 0.135, b.h * 0.22, b.d / 2 + 0.1);
          group.add(dFrame);
        }

        // ---- STONE FOUNDATION ----
        const foundationMat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
        const foundation = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.2, 0.2, b.d + 0.2), foundationMat);
        foundation.position.y = 0.1;
        group.add(foundation);

        // ---- FRONT DOORSTEP ----
        const stepMat = new THREE.MeshLambertMaterial({ color: 0x5a5a5a });
        const step = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.35, 0.1, 0.3), stepMat);
        step.position.set(0, 0.05, b.d / 2 + 0.25);
        group.add(step);
      } else {
        const foundationMat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
        for (const side of [-1, 1]) {
          const pierBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, b.d + 0.2), foundationMat);
          pierBase.position.set(side * (b.w / 2 - 0.675), 0.1, 0);
          group.add(pierBase);
        }
      }

      // ---- ROOF TRIM ----
      const trimMat = new THREE.MeshLambertMaterial({ color: b.roofColor - 0x111111 });
      const roofTrimFront = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, 0.08, 0.08), trimMat);
      roofTrimFront.position.set(0, b.h, b.d / 2 + 0.1);
      group.add(roofTrimFront);
      const roofTrimBack = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, 0.08, 0.08), trimMat);
      roofTrimBack.position.set(0, b.h, -b.d / 2 - 0.1);
      group.add(roofTrimBack);
      // Side roof trim
      const roofTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, b.d + 0.3), trimMat);
      roofTrimL.position.set(-b.w / 2 - 0.1, b.h, 0);
      group.add(roofTrimL);
      const roofTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, b.d + 0.3), trimMat);
      roofTrimR.position.set(b.w / 2 + 0.1, b.h, 0);
      group.add(roofTrimR);

      // ---- WINDOW FLOWER BOXES ----
      if (b.hasWindows) {
        const boxMat = new THREE.MeshLambertMaterial({ color: 0x4a3020 });
        const flowerBoxColors = [0xff5577, 0xffaa44, 0xff66aa, 0xaa66ff];
        for (let wx = -1; wx <= 1; wx += 2) {
          // Box
          const fBox = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.15), boxMat);
          fBox.position.set(wx * (b.w * 0.25), b.h * 0.55 - 0.38, b.d / 2 + 0.12);
          group.add(fBox);
          // Tiny flowers
          for (let fi = 0; fi < 3; fi++) {
            const fc = flowerBoxColors[Math.floor(Math.random() * flowerBoxColors.length)];
            const tiny = new THREE.Mesh(
              new THREE.BoxGeometry(0.08, 0.1, 0.08),
              new THREE.MeshLambertMaterial({ color: fc })
            );
            tiny.position.set(
              wx * (b.w * 0.25) + (fi - 1) * 0.15,
              b.h * 0.55 - 0.28,
              b.d / 2 + 0.12
            );
            group.add(tiny);
          }
        }
      }

      // ---- WINDOW CROSS-PANES ----
      if (b.hasWindows) {
        const paneMat = new THREE.MeshLambertMaterial({ color: 0x2a2018 });
        for (let wx = -1; wx <= 1; wx += 2) {
          // Horizontal pane
          const hPane = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.12), paneMat);
          hPane.position.set(wx * (b.w * 0.25), b.h * 0.55, b.d / 2 + 0.07);
          group.add(hPane);
          // Vertical pane
          const vPane = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.58, 0.12), paneMat);
          vPane.position.set(wx * (b.w * 0.25), b.h * 0.55, b.d / 2 + 0.07);
          group.add(vPane);
        }
      }

      // ---- X-PATTERN TIMBER BRACING ----
      if (b.hasWindows && b.h > 2.5) {
        // Diagonal cross on the front face between windows (decorative "X")
        const diagMat = new THREE.MeshLambertMaterial({ color: 0x3a2a18 });
        // Create X using two thin rotated boxes
        const diagLen = Math.sqrt(b.h * 0.3 * b.h * 0.3 + b.w * 0.2 * b.w * 0.2);
        const diagAngle = Math.atan2(b.h * 0.3, b.w * 0.2);
        for (let side = -1; side <= 1; side += 2) {
          const diag = new THREE.Mesh(new THREE.BoxGeometry(diagLen, 0.06, 0.1), diagMat);
          diag.position.set(0, b.h * 0.38, b.d / 2 + 0.07);
          diag.rotation.z = side * diagAngle;
          group.add(diag);
        }
      }

      // ---- DOOR AWNING / OVERHANG ----
      if (!isOpenGate) {
        const awningMat = new THREE.MeshLambertMaterial({ color: b.roofColor });
        const awning = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.4, 0.06, 0.5), awningMat);
        awning.position.set(0, b.h * 0.48, b.d / 2 + 0.3);
        awning.rotation.x = -0.15;
        group.add(awning);
        // Awning supports
        for (let as = -1; as <= 1; as += 2) {
          const aSup = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.35, 0.04), timberMat);
          aSup.position.set(as * b.w * 0.18, b.h * 0.35, b.d / 2 + 0.45);
          aSup.rotation.x = -0.2;
          group.add(aSup);
        }
      }

      // ---- SECOND STORY COLOR BAND (for taller buildings) ----
      if (b.h > 3) {
        const upperMat = new THREE.MeshLambertMaterial({
          color: b.wallColor + 0x0a0a0a
        });
        const upperBand = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.02, b.h * 0.3, b.d + 0.02), upperMat);
        upperBand.position.y = b.h * 0.78;
        group.add(upperBand);
      }

      // ---- CHIMNEY CAP ----
      if (b.id === "tavern" || b.id === "forge") {
        const capMat = new THREE.MeshLambertMaterial({ color: 0x4a3a2a });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.8), capMat);
        cap.position.set(b.w * 0.3, b.h + b.roofH * 0.6 + 1.05, -b.d * 0.2);
        group.add(cap);
        // Chimney pot
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.2, 6), capMat);
        pot.position.set(b.w * 0.3, b.h + b.roofH * 0.6 + 1.2, -b.d * 0.2);
        group.add(pot);
      }

      // ============ UNIQUE PER-BUILDING FEATURES ============

      // -- TAVERN: Porch with pillars, tankard emblem --
      if (b.id === "tavern") {
        // Porch roof
        const porchRoof = new THREE.Mesh(
          new THREE.BoxGeometry(b.w + 1, 0.1, 1.5),
          new THREE.MeshLambertMaterial({ color: b.roofColor })
        );
        porchRoof.position.set(0, b.h * 0.6, b.d / 2 + 0.8);
        group.add(porchRoof);
        // Porch pillars
        for (let pp = -1; pp <= 1; pp += 2) {
          const pillar = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, b.h * 0.6, 0.15),
            new THREE.MeshLambertMaterial({ color: 0x5a4030 })
          );
          pillar.position.set(pp * (b.w / 2 + 0.3), b.h * 0.3, b.d / 2 + 1.3);
          group.add(pillar);
        }
        // Split porch railings flanking an open 2.0-unit center doorway entrance
        for (const side of [-1, 1]) {
          const railing = new THREE.Mesh(
            new THREE.BoxGeometry(1.75, 0.08, 0.08),
            new THREE.MeshLambertMaterial({ color: 0x5a4030 })
          );
          railing.position.set(side * 1.92, 0.6, b.d / 2 + 1.3);
          group.add(railing);
          const railPost = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.65, 0.12),
            new THREE.MeshLambertMaterial({ color: 0x5a4030 })
          );
          railPost.position.set(side * 1.05, 0.325, b.d / 2 + 1.3);
          group.add(railPost);
        }
        // Tankard emblem on sign
        const tankard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.1, 0.2, 6),
          new THREE.MeshLambertMaterial({ color: 0xccaa55 })
        );
        tankard.position.set(0, b.h * 0.78, b.d / 2 + 0.08);
        group.add(tankard);
      }

      // -- WIZARD TOWER: Parapet, star emblem, extra window tiers --
      if (b.id === "wizard") {
        // Parapet at top
        for (let pi = 0; pi < 8; pi++) {
          const angle = (pi / 8) * Math.PI * 2;
          const merlon = new THREE.Mesh(
            new THREE.BoxGeometry(0.3, 0.4, 0.3),
            new THREE.MeshLambertMaterial({ color: 0x5a4a7a })
          );
          merlon.position.set(
            Math.cos(angle) * b.w * 0.45,
            b.h + 0.2,
            Math.sin(angle) * b.d * 0.45
          );
          group.add(merlon);
        }
        // Extra upper windows (smaller)
        const upperWinMat = new THREE.MeshBasicMaterial({ color: 0x8866ff });
        for (let uw = -1; uw <= 1; uw += 2) {
          const upperWin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.1), upperWinMat);
          upperWin.position.set(uw * (b.w * 0.2), b.h * 0.82, b.d / 2 + 0.06);
          group.add(upperWin);
        }
        // Star emblem glowing
        const starEmblem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.15, 0),
          new THREE.MeshBasicMaterial({ color: 0xaa88ff })
        );
        starEmblem.position.set(0, b.h * 0.78, b.d / 2 + 0.1);
        group.add(starEmblem);
      }

      // -- GALLERY: Balcony, colored trim --
      if (b.id === "gallery") {
        // Balcony
        const balconyFloor = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.6, 0.08, 1),
          new THREE.MeshLambertMaterial({ color: 0x5a4030 })
        );
        balconyFloor.position.set(0, b.h * 0.6, b.d / 2 + 0.6);
        group.add(balconyFloor);
        // Balcony railing
        for (let br = -1; br <= 1; br += 2) {
          const bPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), timberMat);
          bPost.position.set(br * b.w * 0.28, b.h * 0.6 + 0.25, b.d / 2 + 1);
          group.add(bPost);
        }
        const bRail = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.6, 0.04, 0.06),
          timberMat
        );
        bRail.position.set(0, b.h * 0.6 + 0.45, b.d / 2 + 1);
        group.add(bRail);
        // Colored trim accents
        const accentColors = [0xff6688, 0x6688ff, 0xffcc44];
        for (let ai = 0; ai < 3; ai++) {
          const accent = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.1, 0.1),
            new THREE.MeshBasicMaterial({ color: accentColors[ai] })
          );
          accent.position.set((ai - 1) * 0.8, b.h * 0.92, b.d / 2 + 0.07);
          group.add(accent);
        }
      }

      // -- GATE: Arch decoration, raised portcullis lines, shield emblem --
      if (b.id === "gate") {
        // Arch over opening
        const archMat = new THREE.MeshLambertMaterial({ color: 0x5a5068 });
        const arch = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.48, 0.22, 0.3), archMat);
        arch.position.set(0, b.h * 0.56, b.d / 2 + 0.15);
        group.add(arch);
        // Raised portcullis bars (tucked into top of archway so road is open)
        const barMat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
        for (let pb = -3; pb <= 3; pb++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.04), barMat);
          bar.position.set(pb * 0.25, b.h * 0.52, b.d / 2 + 0.12);
          group.add(bar);
        }
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.42, 0.05, 0.05), barMat);
        hBar.position.set(0, b.h * 0.48, b.d / 2 + 0.12);
        group.add(hBar);
        // Shield emblem
        const shieldMat = new THREE.MeshLambertMaterial({ color: 0xccaa33 });
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.08), shieldMat);
        shield.position.set(0, b.h * 0.78, b.d / 2 + 0.1);
        group.add(shield);
        const shieldCenter = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.15, 0.1),
          new THREE.MeshBasicMaterial({ color: 0xcc2244 })
        );
        shieldCenter.position.set(0, b.h * 0.78, b.d / 2 + 0.12);
        group.add(shieldCenter);
      }

      // -- FORGE: Anvil-shaped sign, bellows, extra smoke hood --
      if (b.id === "forge") {
        // Smoke hood over front
        const hoodMat = new THREE.MeshLambertMaterial({ color: 0x3a3030 });
        const hood = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.5, 0.15, 0.8), hoodMat);
        hood.position.set(0, b.h * 0.75, b.d / 2 + 0.5);
        hood.rotation.x = -0.2;
        group.add(hood);
        // Metal accents on walls
        const metalAccent = new THREE.MeshLambertMaterial({ color: 0x555555 });
        for (let ma = 0; ma < 3; ma++) {
          const stud = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), metalAccent);
          stud.position.set((ma - 1) * 0.6, b.h * 0.3, b.d / 2 + 0.07);
          group.add(stud);
        }
      }

      // -- EXIT: Cross/compass decoration --
      if (b.id === "exit") {
        // Compass rose flat on front
        const compassMat = new THREE.MeshBasicMaterial({ color: 0xcccccc });
        const compassH = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.06), compassMat);
        compassH.position.set(0, b.h * 0.75, b.d / 2 + 0.08);
        group.add(compassH);
        const compassV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), compassMat);
        compassV.position.set(0, b.h * 0.75, b.d / 2 + 0.08);
        group.add(compassV);
        // Diagonal
        const compassD1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.06), compassMat);
        compassD1.position.set(0, b.h * 0.75, b.d / 2 + 0.08);
        compassD1.rotation.z = Math.PI / 4;
        group.add(compassD1);
        const compassD2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.06), compassMat);
        compassD2.position.set(0, b.h * 0.75, b.d / 2 + 0.08);
        compassD2.rotation.z = -Math.PI / 4;
        group.add(compassD2);
      }

      // -- NOTICEBOARD: Pinned papers, corkboard --
      if (b.id === "noticeboard") {
        // Cork board
        const corkMat = new THREE.MeshLambertMaterial({ color: 0x9a7a5a });
        const cork = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.7, b.h * 0.4, 0.06), corkMat);
        cork.position.set(0, b.h * 0.7, b.d / 2 + 0.08);
        group.add(cork);
        // Posted papers
        const paperColors = [0xeeeecc, 0xddddbb, 0xffffee, 0xccccaa];
        for (let pp = 0; pp < 4; pp++) {
          const paper = new THREE.Mesh(
            new THREE.BoxGeometry(0.25, 0.3, 0.02),
            new THREE.MeshLambertMaterial({ color: paperColors[pp] })
          );
          paper.position.set(
            (pp % 2 - 0.5) * 0.45,
            b.h * (0.62 + Math.floor(pp / 2) * 0.15),
            b.d / 2 + 0.12
          );
          paper.rotation.z = (Math.random() - 0.5) * 0.15;
          group.add(paper);
        }
      }

      // -- QUEST BOARD: Visible scrolls/quests pinned --
      if (b.id === "questboard") {
        // Extra visible quest papers
        const questPaperMat = new THREE.MeshLambertMaterial({ color: 0xddccaa });
        for (let qp = 0; qp < 3; qp++) {
          const qPaper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.02), questPaperMat);
          qPaper.position.set((qp - 1) * 0.4, b.h * 0.55, b.d / 2 + 0.08);
          qPaper.rotation.z = (Math.random() - 0.5) * 0.1;
          group.add(qPaper);
          // Wax seal
          const seal = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.04, 0.02, 6),
            new THREE.MeshLambertMaterial({ color: 0xcc2222 })
          );
          seal.position.set((qp - 1) * 0.4, b.h * 0.45, b.d / 2 + 0.1);
          seal.rotation.x = Math.PI / 2;
          group.add(seal);
        }
      }

      group.position.set(b.x, 0, b.z);
      if (b.rotY) group.rotation.y = b.rotY;
      scene.add(group);

      // Collision bounds (AABB)
      const pad = 0.25;
      if (isOpenGate) {
        // Gate piers & flanking guard towers leave the central road archway walkable
        addCollider(b.x - 4.2, b.x - 1.35, b.z - b.d / 2 - pad, b.z + b.d / 2 + pad, "gate-west");
        addCollider(b.x + 1.35, b.x + 4.2, b.z - b.d / 2 - pad, b.z + b.d / 2 + pad, "gate-east");
      } else {
        addCollider(
          b.x - b.w / 2 - pad,
          b.x + b.w / 2 + pad,
          b.z - b.d / 2 - pad,
          b.z + b.d / 2 + pad,
          b.id
        );
      }

      // ====== FLOATING BEACON MARKER above building ======
      const beaconColors: Record<string, number> = {
        gate: 0xffdd44,
        tavern: 0xff8833,
        questboard: 0x44ddff,
        wizard: 0xaa66ff,
        gallery: 0xff66aa,
        forge: 0xff4422,
        noticeboard: 0x44ff66,
        exit: 0xffffff,
      };
      const beaconColor = beaconColors[b.id] || 0xffdd44;
      const beaconMat = new THREE.MeshBasicMaterial({ color: beaconColor, transparent: true, opacity: 0.85 });
      const beaconGeo = new THREE.OctahedronGeometry(0.3, 0);
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      const beaconBaseY = b.h + b.roofH + 1.5;
      beacon.position.set(b.x, beaconBaseY, b.z);
      scene.add(beacon);

      // Beacon glow (larger transparent sphere)
      const glowMat = new THREE.MeshBasicMaterial({ color: beaconColor, transparent: true, opacity: 0.15 });
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), glowMat);
      glow.position.set(b.x, beaconBaseY, b.z);
      scene.add(glow);

      beacons.push({ mesh: beacon, glow, baseY: beaconBaseY });

      // Small sign post tucked cleanly beside each building entrance (never inside roads or walls)
      const signPostMat = new THREE.MeshLambertMaterial({ color: 0x4a3020 });
      const signBoardMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
      const entranceSign = new THREE.Group();
      const sPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.08), signPostMat);
      sPost.position.y = 0.9;
      entranceSign.add(sPost);
      const sBoard = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.06), signBoardMat);
      sBoard.position.y = 1.7;
      entranceSign.add(sBoard);
      const stripeMat = new THREE.MeshBasicMaterial({ color: beaconColor });
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.07), stripeMat);
      stripe.position.y = 1.55;
      entranceSign.add(stripe);
      const signOverrides: Partial<Record<BuildingId, [number, number]>> = {
        gate: [-2.2, 12.6],
        tavern: [-10.9, 10.9],
        gallery: [6.4, 2.3],
        forge: [-11.3, 0.3],
        exit: [8.1, -8.8],
      };
      const [signX, signZ] = signOverrides[b.id] ?? [b.x + b.w / 2 + 0.8, b.z + b.d / 2];
      entranceSign.position.set(signX, 0, signZ);
      scene.add(entranceSign);

      // Invisible clickable hitbox wrapping each building for direct mouse/tap inspection
      const hitGeo = new THREE.BoxGeometry(b.w + 1.2, b.h + b.roofH + 2.0, b.d + 1.2);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(b.x, (b.h + b.roofH + 2.0) * 0.5, b.z);
      hitMesh.userData = { clickBuildingId: b.id };
      markDynamicSubtree(hitMesh);
      scene.add(hitMesh);
      clickableBuildingMeshes.push(hitMesh);

      // Razor-sharp full-resolution floating world label above each building
      const labelMeta = BUILDING_WORLD_LABELS[b.id];
      const labelSprite = createWorldLabelSprite({
        emoji: labelMeta.emoji,
        title: labelMeta.title,
        subtitle: labelMeta.subtitle,
        accentHex: labelMeta.accentHex,
        worldScale: 0.96,
      });
      // Cap Wizard's Tower label Y so it stays cleanly framed below top HUD header on desktop & mobile
      const labelY = b.id === "wizard" ? 7.6 : Math.min(b.h + b.roofH + 2.35, 8.6);
      const labelZ = b.id === "wizard" ? b.z + 1.2 : b.z;
      labelSprite.sprite.position.set(b.x, labelY, labelZ);
      labelSprite.sprite.userData = { clickBuildingId: b.id };
      outdoorLabelsGroup.add(labelSprite.sprite);
      buildingLabelMap.set(b.id, labelSprite);
      clickableBuildingMeshes.push(labelSprite.sprite);

      if (bIdx === 3) {
        setSplashProgress(0.45);
        await yieldTask();
        if (disposed) return;
      }
    }

    setSplashProgress(0.5);
    await yieldTask();
    if (disposed) return;

    // ====== DECORATIONS ======
    // Trees
    const treeTrunkMat = new THREE.MeshLambertMaterial({ color: 0x6a4a30 });
    const treeLeafMat = new THREE.MeshLambertMaterial({ color: 0x2a7a2a });
    const treeLeafMat2 = new THREE.MeshLambertMaterial({ color: 0x3a8a3a });

    const addTree = (x: number, z: number, h: number = 3) => {
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.5), treeTrunkMat);
      trunk.position.set(x, h / 2, z);
      trunk.castShadow = true;
      scene.add(trunk);

      const leaves = new THREE.Mesh(
        new THREE.BoxGeometry(2, 2, 2),
        Math.random() > 0.5 ? treeLeafMat : treeLeafMat2
      );
      leaves.position.set(x, h + 1, z);
      leaves.castShadow = true;
      scene.add(leaves);

      const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), treeLeafMat2);
      top.position.set(x, h + 2, z);
      top.castShadow = true;
      scene.add(top);

      // Add tree collision
      addCollider(x - 0.5, x + 0.5, z - 0.5, z + 0.5, "tree");
    };

    // ====== OAK TREE (rounded, layered canopy) ======
    const addOak = (x: number, z: number, h: number = 3, baseY: number = 0) => {
      const tGroup = new THREE.Group();
      // Trunk with bark detail
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.6, h, 0.6), new THREE.MeshLambertMaterial({ color: 0x5a3a1a }));
      trunk.position.y = h / 2;
      trunk.castShadow = true;
      tGroup.add(trunk);
      // Roots
      for (let r = 0; r < 3; r++) {
        const angle = (r / 3) * Math.PI * 2 + Math.random() * 0.5;
        const root = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.6), new THREE.MeshLambertMaterial({ color: 0x4a2a10 }));
        root.position.set(Math.cos(angle) * 0.4, 0.07, Math.sin(angle) * 0.4);
        root.rotation.y = angle;
        tGroup.add(root);
      }
      // Multi-layered canopy
      const leafColors = [0x2a7a2a, 0x3a8a3a, 0x2a6a22, 0x4a9a40];
      const canopyLayers = [
        { y: h + 0.5, s: 2.2 },
        { y: h + 1.2, s: 2.0 },
        { y: h + 1.8, s: 1.5 },
        { y: h + 2.3, s: 0.9 },
      ];
      canopyLayers.forEach(({ y, s }, i) => {
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(s, 0.8, s),
          new THREE.MeshLambertMaterial({ color: leafColors[i % leafColors.length] })
        );
        leaf.position.y = y;
        leaf.rotation.y = i * 0.3;
        leaf.castShadow = true;
        tGroup.add(leaf);
      });
      // Branch stubs
      for (let b = 0; b < 2; b++) {
        const branch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.8), new THREE.MeshLambertMaterial({ color: 0x5a3a1a }));
        branch.position.set(b === 0 ? 0.5 : -0.5, h * 0.7, 0);
        branch.rotation.z = b === 0 ? -0.4 : 0.4;
        tGroup.add(branch);
      }
      tGroup.position.set(x, baseY, z);
      scene.add(tGroup);
      addCollider(x - 0.5, x + 0.5, z - 0.5, z + 0.5, "oak");
      // Undergrowth
      for (let ug = 0; ug < 3; ug++) {
        const ugBush = new THREE.Mesh(
          new THREE.BoxGeometry(0.4 + Math.random() * 0.3, 0.25, 0.4 + Math.random() * 0.3),
          new THREE.MeshLambertMaterial({ color: [0x3a6a28, 0x4a7a38, 0x2a5a1a][ug] })
        );
        ugBush.position.set(x + (Math.random() - 0.5) * 1.5, baseY + 0.12, z + (Math.random() - 0.5) * 1.5);
        scene.add(ugBush);
      }
    };

    // ====== PINE TREE (conical, tiered) ======
    const addPine = (x: number, z: number, h: number = 3.5, baseY: number = 0) => {
      const tGroup = new THREE.Group();
      // Thin trunk
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, 0.3), new THREE.MeshLambertMaterial({ color: 0x4a3018 }));
      trunk.position.y = h / 2;
      trunk.castShadow = true;
      tGroup.add(trunk);
      // Tiered cone layers (bottom to top)
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const tierH = 0.8;
        const tierW = 2.2 - t * 0.45;
        const tierY = h * 0.4 + t * 0.9;
        const tier = new THREE.Mesh(
          new THREE.ConeGeometry(tierW / 2, tierH, 4),
          new THREE.MeshLambertMaterial({ color: [0x1a5a1a, 0x2a6a2a, 0x1a5a22, 0x2a7a2a][t] })
        );
        tier.position.y = tierY;
        tier.rotation.y = Math.PI / 4 + t * 0.2;
        tier.castShadow = true;
        tGroup.add(tier);
      }
      tGroup.position.set(x, baseY, z);
      scene.add(tGroup);
      addCollider(x - 0.4, x + 0.4, z - 0.4, z + 0.4, "pine");
    };

    // ====== BIRCH TREE (white bark, delicate) ======
    const addBirch = (x: number, z: number, h: number = 3) => {
      const tGroup = new THREE.Group();
      // White trunk
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, 0.3), new THREE.MeshLambertMaterial({ color: 0xd8d0c0 }));
      trunk.position.y = h / 2;
      trunk.castShadow = true;
      tGroup.add(trunk);
      // Dark bark marks
      for (let bm = 0; bm < 4; bm++) {
        const mark = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.06, 0.32),
          new THREE.MeshLambertMaterial({ color: 0x3a3530 })
        );
        mark.position.y = 0.5 + bm * 0.7;
        tGroup.add(mark);
      }
      // Lighter, more spread leaves
      const birchLeafMat = new THREE.MeshLambertMaterial({ color: 0x5aaa3a });
      const birchLeafMat2 = new THREE.MeshLambertMaterial({ color: 0x6aba4a });
      for (let cl = 0; cl < 5; cl++) {
        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(1.0 + Math.random() * 0.5, 0.5, 1.0 + Math.random() * 0.5),
          cl % 2 === 0 ? birchLeafMat : birchLeafMat2
        );
        leaf.position.set(
          (Math.random() - 0.5) * 1.2,
          h + 0.3 + cl * 0.35,
          (Math.random() - 0.5) * 1.2
        );
        leaf.rotation.y = Math.random() * Math.PI;
        leaf.castShadow = true;
        tGroup.add(leaf);
      }
      tGroup.position.set(x, 0, z);
      scene.add(tGroup);
      addCollider(x - 0.4, x + 0.4, z - 0.4, z + 0.4, "birch");
    };

    // Scatter trees (mixed types)
    addOak(-14, -8);
    addPine(-12, 4);
    addOak(14, 5, 4);
    addBirch(13, -3);
    addPine(-13, -6, 3.5);
    addBirch(-6, -10, 2.5);
    addOak(6, -12);
    addPine(-15, 10, 4);
    addOak(15, 12, 3);
    addBirch(-4, -14, 3.5);
    addPine(12, -12, 2.5);
    addOak(-16, 6, 3);
    addPine(16, 8, 3.5);
    addBirch(-10, -14, 2.8);
    addOak(10, 14, 3.2);
    addPine(-16, -6, 4);
    addBirch(16, -8, 2.5);
    addOak(-8, 14, 3);

    // Outer perimeter forest silhouettes & stepped cliff ridges sealing every horizon edge & corner
    const outerTreeSpots: [number, number, "oak" | "pine", number][] = [
      // South horizon & road approach
      [-35, 22, "pine", 4.6], [-32, 24, "pine", 4.6], [-26, 25, "oak", 3.8], [-23, 24, "pine", 4.2],
      [-18, 25, "oak", 3.6], [-12, 24, "pine", 3.9], [-6, 24, "pine", 4.1], [-3.2, 23, "oak", 3.5],
      [3.4, 23, "pine", 4.0], [6, 24, "oak", 3.7], [13, 24, "pine", 4.2], [20, 22, "oak", 3.6],
      [24, 16, "pine", 4.4], [27, 21, "pine", 4.5], [31, 23, "pine", 4.6], [35, 22, "oak", 4.1],
      [-15, 31, "pine", 4.5], [14, 30, "oak", 3.8], [-28, 30, "pine", 4.8], [26, 29, "oak", 4.0],
      [-38, 28, "pine", 4.9], [36, 28, "pine", 4.7], [0, 32, "pine", 4.5], [-8, 33, "oak", 4.1], [8, 33, "pine", 4.4],
      // North & North-West / North-East horizon (dense forest ring sealing barren corners)
      [-24, -18, "oak", 3.5], [-18, -24, "pine", 4.4], [-28, -20, "pine", 4.6], [-34, -17, "oak", 3.9],
      [-37, -23, "pine", 4.9], [-31, -27, "oak", 4.1], [-24, -30, "pine", 4.7], [-18, -36, "pine", 4.6],
      [-14, -29, "pine", 4.3], [14, -28, "pine", 4.2], [18, -23, "oak", 3.8], [24, -17, "pine", 4.0],
      [28, -22, "pine", 4.5], [34, -18, "oak", 3.9], [0, -37, "oak", 4.2], [17, -35, "pine", 4.4],
      [-8, -36, "pine", 4.7], [9, -36, "pine", 4.5], [-29, -35, "pine", 4.8], [-38, -32, "oak", 4.3],
      [22, -31, "pine", 4.6], [30, -30, "oak", 4.1], [36, -27, "pine", 4.7], [38, -33, "pine", 4.8],
      [26, -37, "pine", 4.7], [15, -39, "oak", 4.2], [-15, -40, "pine", 4.8], [40, -21, "oak", 4.2],
      // West Whispering Forest outer border
      [-37, 17, "pine", 4.8], [-39, 12, "oak", 4.1], [-37, 7, "pine", 4.7], [-39, 2, "oak", 4.0],
      [-37, -3, "pine", 4.6], [-39, -8, "oak", 4.2], [-38, -13, "pine", 4.8], [-42, 15, "oak", 4.3],
      [-43, 8, "pine", 5.0], [-42, 0, "pine", 4.8], [-43, -7, "oak", 4.2], [-42, -15, "pine", 4.9],
      [-45, -21, "pine", 5.1], [-35, 20, "pine", 4.5], [-46, 4, "pine", 5.0], [-46, 13, "oak", 4.3],
      // East Moonlit Lakeside & SE outer border
      [39, -15, "pine", 4.6], [41, -9, "oak", 3.9], [40, -2, "pine", 4.7], [41, 5, "oak", 4.0],
      [39, 12, "pine", 4.5], [37, 17, "oak", 3.9], [44, -6, "pine", 4.9], [44, 4, "pine", 4.8],
      [44, 14, "pine", 4.7], [32, 16, "oak", 3.9], [45, -14, "pine", 4.9], [46, 10, "oak", 4.2],
    ];
    outerTreeSpots.forEach(([ox, oz, kind, oh]) => {
      if (kind === "oak") {
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.6, oh, 0.6), treeTrunkMat);
        trunk.position.set(ox, oh / 2, oz);
        trunk.castShadow = true;
        scene.add(trunk);
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 2.4), treeLeafMat);
        canopy.position.set(ox, oh + 0.6, oz);
        canopy.castShadow = true;
        scene.add(canopy);
        const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 1.5), treeLeafMat2);
        topCap.position.set(ox, oh + 1.5, oz);
        scene.add(topCap);
      } else {
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.35, oh, 0.35), treeTrunkMat);
        trunk.position.set(ox, oh / 2, oz);
        trunk.castShadow = true;
        scene.add(trunk);
        const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.6, 4), treeLeafMat);
        tier1.position.set(ox, oh * 0.55, oz);
        tier1.rotation.y = Math.PI / 4;
        tier1.castShadow = true;
        scene.add(tier1);
        const tier2 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.4, 4), treeLeafMat2);
        tier2.position.set(ox, oh * 0.9, oz);
        tier2.rotation.y = Math.PI / 4;
        scene.add(tier2);
      }
      if (ox >= -36.5 && ox <= 36.5 && oz >= -34.5 && oz <= 22.5) {
        addCollider(ox - 0.55, ox + 0.55, oz - 0.55, oz + 0.55, "outer-tree");
      }
    });

    // Stepped voxel cliff ridges & mossy boulders framing & sealing outer perimeter borders
    const cliffRockMat = new THREE.MeshLambertMaterial({ color: 0x4a4f5e });
    const cliffCapMat = new THREE.MeshLambertMaterial({ color: 0x315031 });
    const outerCliffRidges: [number, number, number, number, number][] = [
      [-40, -18, 6, 1.8, 5],
      [-34, -23, 7, 2.2, 5],
      [-26, -26, 8, 1.9, 5],
      [-41, -4, 4.5, 1.5, 8],
      [-41, 10, 4.5, 1.6, 8],
      [-37, 21.5, 6, 1.5, 3.6],
      [33, -23, 7, 2.0, 5],
      [25, -26, 7, 1.8, 5],
      [36, 19.5, 6.5, 1.6, 4.5],
      [0, -34.6, 26, 2.1, 3.4],
    ];
    outerCliffRidges.forEach(([cx, cz, cw, ch, cd]) => {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), cliffRockMat);
      rock.position.set(cx, ch / 2 - 0.05, cz);
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
      const moss = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.2, 0.18, cd + 0.2), cliffCapMat);
      moss.position.set(cx, ch, cz);
      moss.receiveShadow = true;
      scene.add(moss);
      if (
        cx + cw / 2 >= -36 &&
        cx - cw / 2 <= 36 &&
        cz + cd / 2 >= -34 &&
        cz - cd / 2 <= 22
      ) {
        addCollider(cx - cw / 2, cx + cw / 2, cz - cd / 2, cz + cd / 2, "outer-cliff");
      }
    });

    // Barrels near tavern
    const barrelMat = new THREE.MeshLambertMaterial({ color: 0x5c3d2e });
    const addBarrel = (x: number, z: number) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.7, 6), barrelMat);
      barrel.position.set(x, 0.35, z);
      barrel.castShadow = true;
      scene.add(barrel);
    };
    addBarrel(-5.5, 9);
    addBarrel(-5.8, 8.5);
    addBarrel(-5.3, 8);
    addBarrel(-10, -3.5);
    addBarrel(11, 0.5);
    addBarrel(7.5, -1);
    addBarrel(-4, 14.5);
    addBarrel(4, 14.5);

    // Crates
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x6a4a2a });
    const addCrate = (x: number, z: number) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), crateMat);
      crate.position.set(x, 0.3, z);
      crate.rotation.y = Math.random() * 0.5;
      crate.castShadow = true;
      scene.add(crate);
    };
    addCrate(6.5, 0.5);
    addCrate(6.2, 1);
    addCrate(-7, -4);
    addCrate(9, -1.5);
    addCrate(-12, 7);
    addCrate(3, 14);
    addCrate(-3, 14);

    // Well tucked neatly on the southeast courtyard between Gate and Notice Board
    const wellX = 4.5;
    const wellZ = 11.0;
    const wellMat = new THREE.MeshLambertMaterial({ color: 0x5a5565 });
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 1, 8), wellMat);
    well.position.set(wellX, 0.5, wellZ);
    well.castShadow = true;
    scene.add(well);
    addCollider(wellX - 0.75, wellX + 0.75, wellZ - 0.75, wellZ + 0.75, "well");
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1, 4), new THREE.MeshLambertMaterial({ color: 0x5c3d2e }));
    wellRoof.position.set(wellX, 2.3, wellZ);
    wellRoof.rotation.y = Math.PI / 4;
    scene.add(wellRoof);
    // Well supports
    for (let i = 0; i < 2; i++) {
      const sup = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), new THREE.MeshLambertMaterial({ color: 0x4a3020 }));
      sup.position.set(wellX + (i === 0 ? -0.6 : 0.6), 1.5, wellZ);
      scene.add(sup);
    }

    // Low timber rail fences flanking the outer south gate approach road
    addFence(-6.0, 19.3, -2.3, 19.3, 4);
    addFence(2.3, 19.3, 6.0, 19.3, 4);

    // ====== LANTERN POSTS along paths (shared geometries/materials, bright emissive glass, single shared plaza light) ======
    const torchLights: { light: THREE.PointLight; baseIntensity: number }[] = [];
    const lanternPostMat = new THREE.MeshLambertMaterial({ color: 0x3a3020 });
    const lanternBodyMat = new THREE.MeshLambertMaterial({ color: 0x2a2018 });
    const lanternGlassMat = markSharedDynamicMaterial(new THREE.MeshBasicMaterial({ color: 0xffcc44 }));
    const lanternPostGeo = new THREE.BoxGeometry(0.15, 2.5, 0.15);
    const lanternBodyGeo = new THREE.BoxGeometry(0.3, 0.35, 0.3);
    const lanternGlassGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const lanternRoofGeo = new THREE.ConeGeometry(0.22, 0.2, 4);

    const addLanternPost = (x: number, z: number) => {
      const post = new THREE.Mesh(lanternPostGeo, lanternPostMat);
      post.position.set(x, 1.25, z);
      scene.add(post);
      const lanternBody = new THREE.Mesh(lanternBodyGeo, lanternBodyMat);
      lanternBody.position.set(x, 2.65, z);
      scene.add(lanternBody);
      const lanternGlass = new THREE.Mesh(lanternGlassGeo, lanternGlassMat);
      lanternGlass.position.set(x, 2.65, z);
      scene.add(lanternGlass);
      const lanternRoof = new THREE.Mesh(lanternRoofGeo, lanternPostMat);
      lanternRoof.position.set(x, 2.95, z);
      lanternRoof.rotation.y = Math.PI / 4;
      scene.add(lanternRoof);
    };

    // Lanterns along main road & gates
    addLanternPost(-2, 6);
    addLanternPost(2, 6);
    addLanternPost(-2, 0);
    addLanternPost(2, 0);
    addLanternPost(-2, -6);
    addLanternPost(2, -6);
    addLanternPost(6, -2);
    addLanternPost(-6, -2);
    addLanternPost(6, 2);
    addLanternPost(-6, 2);
    addLanternPost(-15.8, -2.3);
    addLanternPost(15.8, -2.3);
    addLanternPost(-2.3, -14.2);
    addLanternPost(-2.3, 19.8);
    addLanternPost(2.3, 19.8);

    setSplashProgress(0.58);
    await yieldTask();
    if (disposed) return;

    // ====== STONE WALLS, CORNER BASTIONS & GATE PILLARS ======
    const wallMat2 = new THREE.MeshLambertMaterial({ color: 0x5a5565 });
    const wallTrimMat = new THREE.MeshLambertMaterial({ color: 0x474352 });
    const bastionRoofMat = new THREE.MeshLambertMaterial({ color: 0x4e425e });
    const gateTimberMat = new THREE.MeshLambertMaterial({ color: 0x4d3422 });

    const addWallSegment = (x: number, z: number, w: number, d: number, h: number = 1.55) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat2);
      wall.position.set(x, h / 2, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      scene.add(wall);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.14, d + 0.12), wallTrimMat);
      coping.position.set(x, h + 0.04, z);
      scene.add(coping);
      addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, "wall");
    };
    // North wall (open gate gap at x in [-2.1, 2.1])
    for (let i = -16; i <= 16; i += 4) {
      if (Math.abs(i) < 3) continue;
      addWallSegment(i, -16, 4, 0.85);
    }
    addWallSegment(-2.6, -16, 1.3, 1.3, 2.7);
    addWallSegment(2.6, -16, 1.3, 1.3, 2.7);
    // South wall (open gate gap at x in [-2.1, 2.1], with foregate barbican wing walls connecting to Town Gate towers at z=14)
    for (let i = -16; i <= 16; i += 4) {
      if (Math.abs(i) < 3) continue;
      addWallSegment(i, 18, 4, 0.85);
    }
    addWallSegment(-3.5, 16.0, 0.85, 3.2, 2.4);
    addWallSegment(3.5, 16.0, 0.85, 3.2, 2.4);
    // East wall (sealed continuously into gate pillars at z=±2.8 with zero air gaps)
    for (const z of [-14, -10, 10, 14, 16.5]) {
      addWallSegment(18, z, 0.85, z === 16.5 ? 2.2 : 4);
    }
    addWallSegment(18, -5.65, 0.85, 4.8);
    addWallSegment(18, 5.65, 0.85, 4.8);
    addWallSegment(18, -2.8, 1.3, 1.3, 2.7);
    addWallSegment(18, 2.8, 1.3, 1.3, 2.7);
    // West wall (sealed continuously into gate pillars at z=±2.8 with zero air gaps)
    for (const z of [-14, -10, 10, 14, 16.5]) {
      addWallSegment(-18, z, 0.85, z === 16.5 ? 2.2 : 4);
    }
    addWallSegment(-18, -5.65, 0.85, 4.8);
    addWallSegment(-18, 5.65, 0.85, 4.8);
    addWallSegment(-18, -2.8, 1.3, 1.3, 2.7);
    addWallSegment(-18, 2.8, 1.3, 1.3, 2.7);

    // Open-sky medieval stone gate pillar caps & torches at West Gate (-18,±2.8), East Gate (18,±2.8), and North Gate (±2.6,-16)
    const gatePillarTops: [number, number][] = [
      [-18, -2.8],
      [-18, 2.8],
      [18, -2.8],
      [18, 2.8],
      [-2.6, -16],
      [2.6, -16],
    ];
    gatePillarTops.forEach(([px, pz]) => {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.05, 4), bastionRoofMat);
      cap.position.set(px, 3.3, pz);
      cap.rotation.y = Math.PI / 4;
      cap.castShadow = true;
      scene.add(cap);
      const torch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), lanternGlassMat);
      torch.position.set(px, 2.15, pz);
      scene.add(torch);
    });

    // 4 Corner Bastion Watchtowers at (-18,-16), (18,-16), (-18,18), (18,18)
    const cornerBastions: [number, number][] = [
      [-18, -16],
      [18, -16],
      [-18, 18],
      [18, 18],
    ];
    cornerBastions.forEach(([bx, bz]) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.4, 2.1), wallMat2);
      tower.position.set(bx, 1.7, bz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      scene.add(tower);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.35, 2.35), wallTrimMat);
      collar.position.set(bx, 3.4, bz);
      scene.add(collar);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.7, 4), bastionRoofMat);
      roof.position.set(bx, 4.4, bz);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      scene.add(roof);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.45, 2.18), lanternGlassMat);
      slit.position.set(bx, 2.45, bz);
      scene.add(slit);
      addCollider(bx - 1.1, bx + 1.1, bz - 1.1, bz + 1.1, "corner-bastion");
    });

    // Wall merlon / battlement details along ALL FOUR walls (North, South, East, West)
    const merlonPositions: [number, number, boolean][] = [];
    for (let i = -16; i <= 16; i += 2) {
      if (Math.abs(i) < 3) continue;
      merlonPositions.push([i, -16, false], [i, 18, false]);
    }
    for (let z = -14; z <= 16; z += 2) {
      if (Math.abs(z) < 3) continue;
      merlonPositions.push([-18, z, true], [18, z, true]);
    }
    const merlonInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.62, 0.45, 0.62),
      wallMat2,
      merlonPositions.length
    );
    merlonPositions.forEach(([mx, mz, rot], idx) => {
      dummy.position.set(mx, 1.88, mz);
      dummy.rotation.set(0, rot ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(idx, dummy.matrix);
    });
    merlonInst.instanceMatrix.needsUpdate = true;
    scene.add(merlonInst);

    // North-West Adventurer Training & Smithing Courtyard (fills bare NW corner at x=-12.5, z=-11)
    const nwPad = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.06, 4.2),
      new THREE.MeshLambertMaterial({ color: 0x5c5349 })
    );
    nwPad.position.set(-12.5, 0.03, -11.0);
    nwPad.receiveShadow = true;
    scene.add(nwPad);
    // Stepping stones connecting NW training yard down to the Forge & West Road
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      const st = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.05, 0.55),
        new THREE.MeshLambertMaterial({ color: sIdx % 2 === 0 ? 0x7a6e60 : 0x695e52 })
      );
      st.position.set(-12.5 + (sIdx % 2 === 0 ? -0.18 : 0.18), 0.038, -8.5 + sIdx * 0.95);
      st.receiveShadow = true;
      scene.add(st);
    }
    // Glowing coal brazier warming the NW training courtyard
    const brazierBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.3, 0.58, 7),
      wallTrimMat
    );
    brazierBase.position.set(-10.1, 0.29, -9.3);
    brazierBase.castShadow = true;
    scene.add(brazierBase);
    const brazierEmbers = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.2, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xff7722 })
    );
    brazierEmbers.position.set(-10.1, 0.62, -9.3);
    scene.add(brazierEmbers);
    addCollider(-10.55, -9.65, -9.75, -8.85, "nw-brazier");
    for (const dx of [-13.8, -11.2]) {
      const dPost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 0.18), gateTimberMat);
      dPost.position.set(dx, 0.68, -11.2);
      scene.add(dPost);
      const dBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.24, 0.65, 6),
        new THREE.MeshLambertMaterial({ color: 0xc29b58 })
      );
      dBody.position.set(dx, 0.95, -11.2);
      dBody.castShadow = true;
      scene.add(dBody);
      const dArms = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), gateTimberMat);
      dArms.position.set(dx, 1.05, -11.2);
      scene.add(dArms);
      const dHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.28),
        new THREE.MeshLambertMaterial({ color: 0xd4b272 })
      );
      dHead.position.set(dx, 1.48, -11.2);
      scene.add(dHead);
      addCollider(dx - 0.4, dx + 0.4, -11.6, -10.8, "training-dummy");
    }
    // Weapon rack beside NW training pad
    const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.35), gateTimberMat);
    rackFrame.position.set(-12.5, 0.55, -13.0);
    rackFrame.castShadow = true;
    scene.add(rackFrame);
    addCollider(-13.4, -11.6, -13.3, -12.7, "weapon-rack");

    // ====== MARKET STALL (near town square) ======
    const stallWoodMat = new THREE.MeshLambertMaterial({ color: 0x6a4a2a });
    const stallCanvasMat = new THREE.MeshLambertMaterial({ color: 0xaa3333 });
    const stallCanvasMat2 = new THREE.MeshLambertMaterial({ color: 0x3355aa });

    const addMarketStall = (x: number, z: number, canvasColor: THREE.MeshLambertMaterial) => {
      // Counter
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 1), stallWoodMat);
      counter.position.set(x, 0.4, z);
      counter.castShadow = true;
      scene.add(counter);
      addCollider(x - 1.0, x + 1.0, z - 0.5, z + 0.5, "stall");
      // Posts
      for (let px = -0.8; px <= 0.8; px += 1.6) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2, 0.12), stallWoodMat);
        post.position.set(x + px, 1, z - 0.4);
        scene.add(post);
      }
      // Awning
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 1.4), canvasColor);
      awning.position.set(x, 2, z - 0.1);
      awning.rotation.x = -0.15;
      scene.add(awning);
      // Items on counter (small boxes / spheres)
      for (let ix = -0.6; ix <= 0.6; ix += 0.4) {
        const item = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.2, 0.2),
          new THREE.MeshLambertMaterial({ color: Math.random() > 0.5 ? 0xddaa33 : 0x55aa55 })
        );
        item.position.set(x + ix, 0.9, z);
        scene.add(item);
      }
    };

    addMarketStall(-4, 3, stallCanvasMat);
    addMarketStall(-4, -6, stallCanvasMat2);

    // ====== FLOWER PATCHES / GARDENS ======
    const gardenFlowerColors = [0xff6688, 0xffaa44, 0xaa66ff, 0xff4466, 0x66aaff, 0xffdd44];
    const grassMat = new THREE.MeshLambertMaterial({ color: 0x4a6a38 });

    const addFlowerPatch = (cx: number, cz: number, count: number = 8) => {
      // Grass base
      const grassBase = new THREE.Mesh(new THREE.BoxGeometry(2, 0.15, 1.5), grassMat);
      grassBase.position.set(cx, 0.07, cz);
      scene.add(grassBase);
      for (let i = 0; i < count; i++) {
        const fx = cx + (Math.random() - 0.5) * 1.6;
        const fz = cz + (Math.random() - 0.5) * 1.2;
        const flowerMat = new THREE.MeshLambertMaterial({
          color: gardenFlowerColors[Math.floor(Math.random() * gardenFlowerColors.length)]
        });
        // Stem
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), new THREE.MeshLambertMaterial({ color: 0x3a6a2a }));
        stem.position.set(fx, 0.25, fz);
        scene.add(stem);
        // Flower head
        const flower = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), flowerMat);
        flower.position.set(fx, 0.45, fz);
        scene.add(flower);
      }
    };

    addFlowerPatch(-3, 5);
    addFlowerPatch(7, -7);
    addFlowerPatch(-12, 1);
    addFlowerPatch(12, 7);
    addFlowerPatch(-7, -12);

    // ====== BRIDGE over pond ======
    const bridgeWoodMat = new THREE.MeshLambertMaterial({ color: 0x5a3a20 });
    // Bridge planks
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.15, 5), bridgeWoodMat);
    bridgeDeck.position.set(5, 0.3, -5);
    scene.add(bridgeDeck);
    // Pond water colliders flanking the walkable bridge deck (x in [4.25, 5.75])
    addCollider(2.7, 3.9, -7.0, -3.0, "pond-west");
    addCollider(6.1, 8.3, -7.0, -3.0, "pond-east-pier");
    // Bridge railings
    for (let side = -1; side <= 1; side += 2) {
      for (let pz = -2; pz <= 2; pz += 1) {
        const railing = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), bridgeWoodMat);
        railing.position.set(5 + side * 0.7, 0.6, -5 + pz);
        scene.add(railing);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5), bridgeWoodMat);
      rail.position.set(5 + side * 0.7, 0.9, -5);
      scene.add(rail);
    }

    // ====== HAY BALES ======
    const hayMat = new THREE.MeshLambertMaterial({ color: 0xccaa55 });
    const addHayBale = (x: number, z: number) => {
      const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 8), hayMat);
      hay.position.set(x, 0.25, z);
      hay.rotation.z = Math.PI / 2;
      hay.castShadow = true;
      scene.add(hay);
    };
    addHayBale(-11, 6);
    addHayBale(-11.5, 5.5);
    addHayBale(13, 0);
    addHayBale(13, 0.8);

    // ====== SIGNPOSTS ======
    const signMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
    const addSignpost = (x: number, z: number, rotY: number = 0) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2, 0.12), signMat);
      post.position.set(x, 1, z);
      post.castShadow = true;
      scene.add(post);
      // Sign boards pointing in directions
      for (let i = 0; i < 2; i++) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 0.08), signMat);
        board.position.set(x + 0.4, 1.8 - i * 0.45, z);
        board.rotation.y = rotY + i * 0.4;
        scene.add(board);
      }
    };
    addSignpost(-2.3, 10.7, 0.25);
    addSignpost(3, -3, -0.3);

    // ====== PORTFOLIO STORYTELLING PROPS (Web Dev Terminal Lectern + Blender 3D Wireframe Sculpture) ======
    // Glowing arcane code-terminal lectern beside Quest Board signaling Full-Stack Web Dev
    const devDeskBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.85, 0.55),
      new THREE.MeshLambertMaterial({ color: 0x3b344c })
    );
    devDeskBase.position.set(-2.3, 0.425, 3.2);
    devDeskBase.castShadow = true;
    scene.add(devDeskBase);
    const devMonitorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.5, 0.1),
      new THREE.MeshLambertMaterial({ color: 0x222030 })
    );
    devMonitorFrame.position.set(-2.3, 1.12, 3.12);
    scene.add(devMonitorFrame);
    const devMonitorScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.38, 0.04),
      new THREE.MeshBasicMaterial({ color: 0x3ae2b8 })
    );
    devMonitorScreen.position.set(-2.3, 1.12, 3.18);
    scene.add(devMonitorScreen);
    addCollider(-2.8, -1.8, 2.85, 3.55, "dev-terminal");

    // 3D Wireframe Voxel Cube Pedestal beside The Forge signaling Blender 3D modeling
    const wirePedestal = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.65, 0.7),
      new THREE.MeshLambertMaterial({ color: 0x4b4656 })
    );
    wirePedestal.position.set(-6.3, 0.325, -4.2);
    wirePedestal.castShadow = true;
    scene.add(wirePedestal);
    const wireSculpture = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xff8844, wireframe: true })
    );
    wireSculpture.position.set(-6.3, 1.05, -4.2);
    wireSculpture.rotation.set(0.55, 0.78, 0.25);
    scene.add(wireSculpture);
    addCollider(-6.75, -5.85, -4.65, -3.75, "forge-3d-pedestal");

    // ====== MUSHROOMS (near trees) ======
    const mushroomCapMat = new THREE.MeshLambertMaterial({ color: 0xcc3333 });
    const mushroomStemMat = new THREE.MeshLambertMaterial({ color: 0xeeeecc });
    const addMushroom = (x: number, z: number, scale: number = 1) => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.08 * scale, 0.2 * scale, 6), mushroomStemMat);
      stem.position.set(x, 0.1 * scale, z);
      scene.add(stem);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15 * scale, 0.12 * scale, 6), mushroomCapMat);
      cap.position.set(x, 0.25 * scale, z);
      scene.add(cap);
    };
    addMushroom(-13.5, -7.5);
    addMushroom(-13.2, -7.8, 0.7);
    addMushroom(6.5, -11.5);
    addMushroom(-5.5, -9.5, 0.8);
    addMushroom(14.5, 5.5, 0.6);

    // ====== WATER REEDS near pond (instanced, shared material) ======
    const waterReedMat = new THREE.MeshLambertMaterial({ color: 0x3a6a3a });
    const waterReedInst = new THREE.InstancedMesh(unitBoxGeo, waterReedMat, 8);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const rx = 5 + Math.cos(angle) * 2.3;
      const rz = -5 + Math.sin(angle) * 2.3;
      const h = 0.6 + Math.random() * 0.4;
      dummy.position.set(rx, 0.4, rz);
      dummy.rotation.set(0, 0, (Math.random() - 0.5) * 0.2);
      dummy.scale.set(0.04, h, 0.04);
      dummy.updateMatrix();
      waterReedInst.setMatrixAt(i, dummy.matrix);
    }
    waterReedInst.instanceMatrix.needsUpdate = true;
    scene.add(waterReedInst);

    // ====== BUILDING-SPECIFIC PROPS ======

    // -- FORGE: Anvil, quenching trough, glowing coals --
    const anvilMat = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.4), anvilMat);
    anvil.position.set(-7.5, 0.25, -2);
    anvil.castShadow = true;
    scene.add(anvil);
    // Anvil horn
    const anvilHorn = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.6), anvilMat);
    anvilHorn.position.set(-7.5, 0.45, -2);
    scene.add(anvilHorn);
    // Quenching trough
    const troughMat = new THREE.MeshLambertMaterial({ color: 0x4a3a2a });
    const trough = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.5), troughMat);
    trough.position.set(-7.2, 0.2, -3.2);
    scene.add(trough);
    const troughWater = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.3), waterMat);
    troughWater.position.set(-7.2, 0.35, -3.2);
    scene.add(troughWater);
    // Glowing coal pile
    const coalMat = new THREE.MeshBasicMaterial({ color: 0xff3311 });
    const coals = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.5), coalMat);
    coals.position.set(-8, 0.08, -0.5);
    scene.add(coals);
    // Hanging tools on wall
    for (let i = 0; i < 3; i++) {
      const tool = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.6, 0.06),
        new THREE.MeshLambertMaterial({ color: 0x555555 })
      );
      tool.position.set(-11.05, 1.5 + i * 0.15, -2 + i * 0.5);
      tool.rotation.z = 0.1;
      scene.add(tool);
    }

    // -- TAVERN: Outdoor tables, benches, mugs, hanging sign --
    const tableMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    const addTable = (x: number, z: number) => {
      // Table top
      const top = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.8), tableMat);
      top.position.set(x, 0.7, z);
      top.castShadow = true;
      scene.add(top);
      // 4 legs
      for (let lx = -0.4; lx <= 0.4; lx += 0.8) {
        for (let lz = -0.3; lz <= 0.3; lz += 0.6) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), tableMat);
          leg.position.set(x + lx, 0.35, z + lz);
          scene.add(leg);
        }
      }
      // Mug on table
      const mugMat = new THREE.MeshLambertMaterial({ color: 0x8a6a4a });
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 6), mugMat);
      mug.position.set(x + 0.2, 0.8, z);
      scene.add(mug);
      // Plate
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 8), new THREE.MeshLambertMaterial({ color: 0xccbbaa }));
      plate.position.set(x - 0.15, 0.76, z + 0.1);
      scene.add(plate);
    };
    addTable(-5.5, 10.5);
    addTable(-5.5, 11.5);
    // Bench
    const benchMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    const addBench = (x: number, z: number, rotY: number = 0) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.3), benchMat);
      seat.position.set(x, 0.4, z);
      seat.rotation.y = rotY;
      scene.add(seat);
      for (let lx = -0.5; lx <= 0.5; lx += 1) {
        const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), benchMat);
        bLeg.position.set(x + lx * Math.cos(rotY), 0.2, z + lx * Math.sin(rotY));
        scene.add(bLeg);
      }
    };
    addBench(-6.5, 10.5);
    addBench(-6.5, 11.5);
    // Tavern hanging sign
    const tavernSignPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), tableMat);
    tavernSignPost.position.set(-5.5, 2.5, 10.2);
    scene.add(tavernSignPost);
    const tavernSignArm = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 0.06), tableMat);
    tavernSignArm.position.set(-5, 3.2, 10.2);
    scene.add(tavernSignArm);
    const tavernSignBoard = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.06), new THREE.MeshLambertMaterial({ color: 0x6a4a2a }));
    tavernSignBoard.position.set(-4.7, 2.85, 10.2);
    scene.add(tavernSignBoard);

    // -- GALLERY: Easels with canvases outside --
    const easelMat = new THREE.MeshLambertMaterial({ color: 0x5a4030 });
    const addEasel = (x: number, z: number, canvasColor: number) => {
      // A-frame legs
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.06), easelMat);
      legA.position.set(x - 0.15, 0.75, z);
      legA.rotation.z = 0.08;
      scene.add(legA);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.06), easelMat);
      legB.position.set(x + 0.15, 0.75, z);
      legB.rotation.z = -0.08;
      scene.add(legB);
      // Back support
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), easelMat);
      back.position.set(x, 0.65, z - 0.2);
      back.rotation.x = 0.25;
      scene.add(back);
      // Canvas
      const canvas = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.5, 0.04),
        new THREE.MeshLambertMaterial({ color: canvasColor })
      );
      canvas.position.set(x, 1.2, z + 0.05);
      scene.add(canvas);
    };
    addEasel(11.5, 1, 0x4488cc);
    addEasel(11.5, -1, 0xcc6644);
    // Paint palette on the ground
    const palette = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0x8a6a4a }));
    palette.position.set(11.3, 0.02, 0);
    scene.add(palette);
    // Paint dots on palette
    [0xff3333, 0x3333ff, 0xffff33, 0x33ff33].forEach((c, i) => {
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.06), new THREE.MeshBasicMaterial({ color: c }));
      dot.position.set(11.3 + (i % 2) * 0.1 - 0.05, 0.05, (Math.floor(i / 2)) * 0.1 - 0.05);
      scene.add(dot);
    });

    // -- WIZARD TOWER: Floating crystals (animated), magic circle --
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0x8844ff, transparent: true, opacity: 0.7 });
    const crystals: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), crystalMat);
      crystal.position.set(
        Math.cos(angle) * 2.5,
        4,
        -10 + Math.sin(angle) * 2.5
      );
      scene.add(crystal);
      crystals.push(crystal);
    }
    // Magic circle on ground (outer radii wrap visibly around the 3.7x3.7 stone base)
    const magicCircleMat = new THREE.MeshBasicMaterial({ color: 0x8844ff, transparent: true, opacity: 0.34 });
    const magicCircle = new THREE.Mesh(new THREE.RingGeometry(2.38, 2.68, 24), magicCircleMat);
    magicCircle.rotation.x = -Math.PI / 2;
    magicCircle.position.set(0, 0.08, -10);
    scene.add(magicCircle);
    // Inner circle
    const innerCircle = new THREE.Mesh(new THREE.RingGeometry(1.98, 2.14, 20), magicCircleMat);
    innerCircle.rotation.x = -Math.PI / 2;
    innerCircle.position.set(0, 0.08, -10);
    scene.add(innerCircle);

    // -- GATE: Guard tower extension, steep spire roofs, flag, torches (fused cleanly with gate piers) --
    for (let side = -1; side <= 1; side += 2) {
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 6.6, 1.65),
        new THREE.MeshLambertMaterial({ color: 0x6a6078 })
      );
      tower.position.set(side * 3.3, 3.3, 14);
      tower.castShadow = true;
      scene.add(tower);
      // Tower top battlement collar
      const battlement = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.4, 1.85),
        new THREE.MeshLambertMaterial({ color: 0x564d63 })
      );
      battlement.position.set(side * 3.3, 6.7, 14);
      scene.add(battlement);
      // Steep medieval spire roof on each guard tower
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(1.45, 1.8, 4),
        new THREE.MeshLambertMaterial({ color: 0x6a5545 })
      );
      spire.position.set(side * 3.3, 7.8, 14);
      spire.rotation.y = Math.PI / 4;
      spire.castShadow = true;
      scene.add(spire);
    }
    // Flag on right tower peak
    const flagPole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.6, 0.06), new THREE.MeshLambertMaterial({ color: 0x4a3020 }));
    flagPole.position.set(3.5, 9.1, 14);
    scene.add(flagPole);
    const flagMat = new THREE.MeshLambertMaterial({ color: 0xcc2244, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.02), flagMat);
    flag.position.set(4.0, 9.6, 14);
    scene.add(flag);

    // ====== CAMPFIRE (near town center) ======
    const campfireGroup = new THREE.Group();
    // Stone ring
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.2, 0.25),
        new THREE.MeshLambertMaterial({ color: 0x555555 + Math.floor(Math.random() * 0x111111) })
      );
      stone.position.set(Math.cos(angle) * 0.5, 0.1, Math.sin(angle) * 0.5);
      stone.rotation.y = angle;
      campfireGroup.add(stone);
    }
    // Logs
    const logMat = new THREE.MeshLambertMaterial({ color: 0x4a2a1a });
    const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6), logMat);
    log1.position.set(0, 0.15, 0);
    log1.rotation.z = Math.PI / 2;
    log1.rotation.y = 0.3;
    campfireGroup.add(log1);
    const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 6), logMat);
    log2.position.set(0, 0.15, 0);
    log2.rotation.z = Math.PI / 2;
    log2.rotation.y = -0.4;
    campfireGroup.add(log2);
    // Fire cubes (animated later)
    const fireMats = [
      new THREE.MeshBasicMaterial({ color: 0xff4400, transparent: true, opacity: 0.9 }),
      new THREE.MeshBasicMaterial({ color: 0xff8800, transparent: true, opacity: 0.8 }),
      new THREE.MeshBasicMaterial({ color: 0xffcc00, transparent: true, opacity: 0.7 }),
    ];
    const fireCubes: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const size = 0.1 + Math.random() * 0.15;
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(size, size, size),
        fireMats[Math.floor(Math.random() * fireMats.length)]
      );
      cube.position.set(
        (Math.random() - 0.5) * 0.3,
        0.2 + Math.random() * 0.3,
        (Math.random() - 0.5) * 0.3
      );
      campfireGroup.add(cube);
      fireCubes.push(cube);
    }
    campfireGroup.position.set(3, 0, -8);
    scene.add(campfireGroup);
    addCollider(2.35, 3.65, -8.65, -7.35, "campfire");
    // Campfire light
    const campfireLight = new THREE.PointLight(0xff6622, 3, 10, 1.5);
    campfireLight.position.set(3, 1, -8);
    scene.add(campfireLight);
    torchLights.push({ light: campfireLight, baseIntensity: 3 });

    // ====== WAGON (parked near forge) ======
    const wagonWoodMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    const wagonGroup = new THREE.Group();
    // Wagon bed
    const wagonBed = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 1.2), wagonWoodMat);
    wagonBed.position.y = 0.5;
    wagonGroup.add(wagonBed);
    // Wagon sides
    const wagonSide1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.5, 0.08), wagonWoodMat);
    wagonSide1.position.set(0, 0.8, 0.6);
    wagonGroup.add(wagonSide1);
    const wagonSide2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.5, 0.08), wagonWoodMat);
    wagonSide2.position.set(0, 0.8, -0.6);
    wagonGroup.add(wagonSide2);
    const wagonBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 1.2), wagonWoodMat);
    wagonBack.position.set(-1.25, 0.8, 0);
    wagonGroup.add(wagonBack);
    // Wheels (4)
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
    for (let wx = -0.9; wx <= 0.9; wx += 1.8) {
      for (let wz = -0.65; wz <= 0.65; wz += 1.3) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 8), wheelMat);
        wheel.position.set(wx, 0.3, wz);
        wheel.rotation.x = Math.PI / 2;
        wagonGroup.add(wheel);
      }
    }
    // Cargo in wagon
    const cargo1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.5), crateMat);
    cargo1.position.set(-0.5, 0.8, 0);
    wagonGroup.add(cargo1);
    const cargo2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4), new THREE.MeshLambertMaterial({ color: 0x886644 }));
    cargo2.position.set(0.3, 0.75, 0.2);
    wagonGroup.add(cargo2);
    wagonGroup.position.set(-13, 0, -5);
    wagonGroup.rotation.y = 0.3;
    wagonGroup.castShadow = true;
    scene.add(wagonGroup);
    addCollider(-14.4, -11.6, -6.0, -4.0, "wagon");

    // ====== CLOTHESLINES (between buildings) ======
    const ropeMat = new THREE.MeshLambertMaterial({ color: 0x8a7a6a });
    // Line between tavern area posts
    const clothLine = new THREE.Mesh(new THREE.BoxGeometry(3, 0.03, 0.03), ropeMat);
    clothLine.position.set(-8, 2.8, 11);
    scene.add(clothLine);
    // Hanging clothes
    const clothColors = [0xcc4444, 0x4444cc, 0xcccc44, 0x44cc44, 0xffffff];
    for (let i = 0; i < 4; i++) {
      const cloth = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.4 + Math.random() * 0.2, 0.04),
        new THREE.MeshLambertMaterial({ color: clothColors[Math.floor(Math.random() * clothColors.length)] })
      );
      cloth.position.set(-9 + i * 0.8, 2.45, 11);
      cloth.rotation.z = (Math.random() - 0.5) * 0.15;
      scene.add(cloth);
    }

    // ====== STEPPING STONES (near pond) ======
    const steppingStoneMat = new THREE.MeshLambertMaterial({ color: 0x6a6a6a });
    const steppingStonePositions = [
      [3, -4], [3.5, -4.5], [4, -5], [4.5, -5.5], [3.5, -6],
    ];
    steppingStonePositions.forEach(([sx, sz]) => {
      const stone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.3, 0.12, 6),
        steppingStoneMat
      );
      stone.position.set(sx, 0.06, sz);
      scene.add(stone);
    });

    // ====== BUSHES (varied foliage) ======
    const bushMat1 = new THREE.MeshLambertMaterial({ color: 0x2a6a2a });
    const bushMat2 = new THREE.MeshLambertMaterial({ color: 0x3a7a3a });
    const bushMat3 = new THREE.MeshLambertMaterial({ color: 0x2a5a1a });
    const addBush = (x: number, z: number, s: number = 1) => {
      const mat = [bushMat1, bushMat2, bushMat3][Math.floor(Math.random() * 3)];
      const bush = new THREE.Mesh(new THREE.BoxGeometry(0.8 * s, 0.5 * s, 0.8 * s), mat);
      bush.position.set(x, 0.25 * s, z);
      bush.castShadow = true;
      scene.add(bush);
      // Second layer
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.3 * s, 0.5 * s), bushMat2);
      top.position.set(x + 0.1, 0.5 * s, z);
      scene.add(top);
    };
    addBush(-6, 5);
    addBush(6, 4, 0.8);
    addBush(-14, -4, 1.2);
    addBush(14, -6);
    addBush(-3, -8, 0.9);
    addBush(10, 5, 0.7);
    addBush(-10, 10);
    addBush(8, -8, 1.1);
    addBush(-16, -10, 0.8);
    addBush(16, -2, 0.9);

    // ====== ROCK CLUSTERS ======
    const rockMat1 = new THREE.MeshLambertMaterial({ color: 0x6a6a6a });
    const rockMat2 = new THREE.MeshLambertMaterial({ color: 0x7a7a7a });
    const addRockCluster = (x: number, z: number) => {
      for (let i = 0; i < 3; i++) {
        const rSize = 0.2 + Math.random() * 0.3;
        const rock = new THREE.Mesh(
          new THREE.BoxGeometry(rSize, rSize * 0.7, rSize),
          Math.random() > 0.5 ? rockMat1 : rockMat2
        );
        rock.position.set(
          x + (Math.random() - 0.5) * 0.8,
          rSize * 0.35,
          z + (Math.random() - 0.5) * 0.8
        );
        rock.rotation.y = Math.random() * Math.PI;
        rock.rotation.x = (Math.random() - 0.5) * 0.3;
        scene.add(rock);
      }
    };
    addRockCluster(-15, -12);
    addRockCluster(15, -10);
    addRockCluster(-10, 14);
    addRockCluster(12, 14);
    addRockCluster(8, -14);
    addRockCluster(-8, -14);

    // ====== PUDDLES (reflective ground patches) ======
    const puddleMat = new THREE.MeshLambertMaterial({
      color: 0x334466,
      transparent: true,
      opacity: 0.4,
    });
    const addPuddle = (x: number, z: number, s: number = 1) => {
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.5 * s, 0.5 * s, 0.03, 8), puddleMat);
      puddle.position.set(x, 0.02, z);
      scene.add(puddle);
    };
    addPuddle(-1, 9, 0.8);
    addPuddle(2, -4, 1.2);
    addPuddle(-5, -1, 0.6);
    addPuddle(7, 2, 0.7);

    // ====== GRASS TUFTS (scattered detail) ======
    const grassTuftMat = new THREE.MeshLambertMaterial({ color: 0x4a7a38 });
    const grassTuftMat2 = new THREE.MeshLambertMaterial({ color: 0x3a6a28 });
    for (let i = 0; i < 60; i++) {
      const gx = (Math.random() - 0.5) * 36;
      const gz = (Math.random() - 0.5) * 36;
      // Skip if on path
      if (Math.abs(gx) < 2 && gz > -12 && gz < 18) continue;
      if (Math.abs(gz) < 2 && gx > -12 && gx < 12) continue;
      const tuft = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.15 + Math.random() * 0.1, 0.04),
        Math.random() > 0.5 ? grassTuftMat : grassTuftMat2
      );
      tuft.position.set(gx, 0.1, gz);
      tuft.rotation.y = Math.random() * Math.PI;
      scene.add(tuft);
    }

    // ====== CHIMNEY SMOKE PARTICLES ======
    const smokeCount = 20;
    const smokeGeo = new THREE.BufferGeometry();
    const smokePositions = new Float32Array(smokeCount * 3);
    const smokeSpeeds = new Float32Array(smokeCount);
    const chimneyPositions = [
      { x: -8 + 5 * 0.3, z: 8 - 5 * 0.2 }, // tavern
      { x: -9 + 4 * 0.3, z: -2 - 4 * 0.2 }, // forge
    ];
    for (let i = 0; i < smokeCount; i++) {
      const cp = chimneyPositions[i % chimneyPositions.length];
      smokePositions[i * 3] = cp.x + (Math.random() - 0.5) * 0.3;
      smokePositions[i * 3 + 1] = 5 + Math.random() * 3;
      smokePositions[i * 3 + 2] = cp.z + (Math.random() - 0.5) * 0.3;
      smokeSpeeds[i] = 0.3 + Math.random() * 0.6;
    }
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePositions, 3));
    const smokeMat = new THREE.PointsMaterial({
      color: 0x888888,
      size: 0.4,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    scene.add(new THREE.Points(smokeGeo, smokeMat));

    // ====== NOTICE BOARD: Trophy shelf, certificates ======
    // Small trophy display
    const trophyMat = new THREE.MeshLambertMaterial({ color: 0xccaa33 });
    const trophy = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.4, 6), trophyMat);
    trophy.position.set(9.5, 0.2, 9);
    scene.add(trophy);
    const trophyCup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.08, 0.15, 6), trophyMat);
    trophyCup.position.set(9.5, 0.45, 9);
    scene.add(trophyCup);
    // Scroll rack
    for (let i = 0; i < 3; i++) {
      const scroll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6),
        new THREE.MeshLambertMaterial({ color: 0xddccaa })
      );
      scroll.position.set(9.8, 0.2, 7.5 + i * 0.3);
      scroll.rotation.z = Math.PI / 2;
      scene.add(scroll);
    }

    // ====== TOWN FOUNTAIN (center feature) ======
    const fountainMat = new THREE.MeshLambertMaterial({ color: 0x6a6a7a });
    // Base pool
    const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.4, 8), fountainMat);
    fountainBase.position.set(-3.5, 0.2, -3.5);
    scene.add(fountainBase);
    addCollider(-5.0, -2.0, -5.0, -2.0, "fountain");
    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.15, 8),
      new THREE.MeshLambertMaterial({ color: 0x3366cc, transparent: true, opacity: 0.5 })
    );
    fountainWater.position.set(-3.5, 0.35, -3.5);
    scene.add(fountainWater);
    // Center pillar
    const fountainPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), fountainMat);
    fountainPillar.position.set(-3.5, 1.1, -3.5);
    scene.add(fountainPillar);
    // Top bowl
    const fountainBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.3, 0.25, 8), fountainMat);
    fountainBowl.position.set(-3.5, 1.9, -3.5);
    scene.add(fountainBowl);
    // Water in top bowl
    const topWater = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.08, 8),
      new THREE.MeshBasicMaterial({ color: 0x5588dd, transparent: true, opacity: 0.6 })
    );
    topWater.position.set(-3.5, 2.0, -3.5);
    scene.add(topWater);
    // Water drop particles
    const dropCount = 12;
    const dropGeo = new THREE.BufferGeometry();
    const dropPos = new Float32Array(dropCount * 3);
    const dropSpeeds = new Float32Array(dropCount);
    for (let i = 0; i < dropCount; i++) {
      const a = (i / dropCount) * Math.PI * 2;
      dropPos[i * 3] = -3.5 + Math.cos(a) * 0.3;
      dropPos[i * 3 + 1] = 1.8 + Math.random();
      dropPos[i * 3 + 2] = -3.5 + Math.sin(a) * 0.3;
      dropSpeeds[i] = 1.2 + Math.random() * 1.2;
    }
    dropGeo.setAttribute("position", new THREE.BufferAttribute(dropPos, 3));
    const dropMat = new THREE.PointsMaterial({
      color: 0x88bbff,
      size: 0.15,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    scene.add(new THREE.Points(dropGeo, dropMat));

    // ====== DOCK / PIER at pond ======
    const dockMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    // Pier planks
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 3), dockMat);
    pier.position.set(7, 0.25, -5);
    scene.add(pier);
    // Pier supports
    for (let pz = -1; pz <= 1; pz++) {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), dockMat);
      support.position.set(7, 0.12, -5 + pz * 1.2);
      scene.add(support);
    }
    // Moored boat
    const boatMat = new THREE.MeshLambertMaterial({ color: 0x5c3d2e });
    const boatHull = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 1.2), boatMat);
    boatHull.position.set(7.8, 0.15, -5);
    scene.add(boatHull);
    const boatBow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.3), boatMat);
    boatBow.position.set(7.8, 0.18, -5.7);
    boatBow.rotation.y = 0;
    scene.add(boatBow);
    // Rope from boat to pier
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.03), new THREE.MeshLambertMaterial({ color: 0x8a7a5a }));
    rope.position.set(7.4, 0.28, -5.3);
    rope.rotation.y = 0.3;
    scene.add(rope);

    // ====== WOOD PILE (near forge) ======
    const logWoodMat = new THREE.MeshLambertMaterial({ color: 0x5a3a1a });
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4 - row; col++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 6), logWoodMat);
        log.position.set(-11.5, 0.12 + row * 0.2, -1 + col * 0.22);
        log.rotation.x = Math.PI / 2;
        scene.add(log);
      }
    }

    // ====== MEMORIAL STONES (near exit) ======
    const memorialMat = new THREE.MeshLambertMaterial({ color: 0x6a6a6a });
    for (let i = 0; i < 3; i++) {
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.6 + i * 0.1, 0.12),
        memorialMat
      );
      stone.position.set(12 + i * 0.8, 0.3 + i * 0.05, -11.5);
      scene.add(stone);
      // Cross on top of largest
      if (i === 2) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.06), memorialMat);
        cross.position.set(12 + i * 0.8, 0.75, -11.5);
        scene.add(cross);
        const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.06), memorialMat);
        crossArm.position.set(12 + i * 0.8, 0.7, -11.5);
        scene.add(crossArm);
      }
    }

    // ====== POTION BOTTLES (near wizard tower) ======
    const potionColors = [0xff3366, 0x33ff66, 0x3366ff, 0xffaa00, 0xaa33ff];
    for (let i = 0; i < 5; i++) {
      const pColor = potionColors[i % potionColors.length];
      // Bottle body
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.2, 6),
        new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 0.7 })
      );
      bottle.position.set(1.5 + i * 0.25, 0.1, -8.5);
      scene.add(bottle);
      // Bottle neck
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.04, 0.08, 6),
        new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 0.7 })
      );
      neck.position.set(1.5 + i * 0.25, 0.24, -8.5);
      scene.add(neck);
    }

    // ====== HANGING WALL LANTERNS (shared geometries/materials, bright emissive glass) ======
    const wallLanternMat = new THREE.MeshLambertMaterial({ color: 0x2a2018 });
    const wallBracketGeo = new THREE.BoxGeometry(0.4, 0.06, 0.06);
    const wallLanternGeo = new THREE.BoxGeometry(0.2, 0.25, 0.2);
    const wallGlowGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const addWallLantern = (x: number, y: number, z: number) => {
      const bracket = new THREE.Mesh(wallBracketGeo, wallLanternMat);
      bracket.position.set(x, y, z);
      scene.add(bracket);
      const lantern = new THREE.Mesh(wallLanternGeo, wallLanternMat);
      lantern.position.set(x + 0.2, y - 0.15, z);
      scene.add(lantern);
      const glowCube = new THREE.Mesh(wallGlowGeo, lanternGlassMat);
      glowCube.position.set(x + 0.2, y - 0.15, z);
      scene.add(glowCube);
    };
    // Tavern wall lanterns
    addWallLantern(-5.6, 2.5, 10.5);
    addWallLantern(-10.5, 2.5, 8);
    // Gallery wall lantern
    addWallLantern(11.6, 2, 0);
    // Forge wall lantern
    addWallLantern(-7.1, 2, -2);
    // Gate wall lanterns
    addWallLantern(-2.5, 3, 14);
    addWallLantern(2.5, 3, 14);

    // ====== WEATHER VANE (on tavern roof: h=3.5, roofH=2 => peak at y=5.5) ======
    const tavernPeakY = 3.5 + 2;
    const vaneMat = new THREE.MeshLambertMaterial({ color: 0x4a4a4a });
    const vanePole = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), vaneMat);
    vanePole.position.set(-8, tavernPeakY + 0.45, 8);
    scene.add(vanePole);
    const vaneArrow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.04), vaneMat);
    vaneArrow.position.set(-8, tavernPeakY + 0.75, 8);
    scene.add(vaneArrow);
    // Arrow tip
    const vaneHead = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.2, 3),
      new THREE.MeshLambertMaterial({ color: 0xccaa33 })
    );
    vaneHead.position.set(-7.6, tavernPeakY + 0.75, 8);
    vaneHead.rotation.z = -Math.PI / 2;
    scene.add(vaneHead);

    // ====== STONE SLAB CROSSROAD ======
    const slabMat = new THREE.MeshLambertMaterial({ color: 0x7a6a58 });
    // Center crossroad decoration
    for (let sx = -1; sx <= 1; sx++) {
      for (let sz = -1; sz <= 1; sz++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.8), slabMat);
        slab.position.set(sx * 0.9, 0.08, sz * 0.9);
        slab.rotation.y = Math.random() * 0.1;
        scene.add(slab);
      }
    }

    // ====== SCARECROW (near gardens) ======
    const scarecrowMat = new THREE.MeshLambertMaterial({ color: 0x5a4020 });
    const scPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1), scarecrowMat);
    scPost.position.set(-3, 1, 3.5);
    scene.add(scPost);
    // Arms
    const scArms = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), scarecrowMat);
    scArms.position.set(-3, 1.6, 3.5);
    scene.add(scArms);
    // Head (pumpkin colored)
    const scHead = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.3, 0.3),
      new THREE.MeshLambertMaterial({ color: 0xcc7722 })
    );
    scHead.position.set(-3, 2.15, 3.5);
    scene.add(scHead);
    // Hat
    const scHat = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.3, 4), new THREE.MeshLambertMaterial({ color: 0x2a2018 }));
    scHat.position.set(-3, 2.4, 3.5);
    scHat.rotation.y = Math.PI / 4;
    scene.add(scHat);
    // Hanging cloth scraps
    for (let i = 0; i < 3; i++) {
      const scrap = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.3 + Math.random() * 0.2, 0.03),
        new THREE.MeshLambertMaterial({ color: [0x6a5a3a, 0x8a7a5a, 0x5a4a2a][i] })
      );
      scrap.position.set(-3 + (i - 1) * 0.35, 1.3, 3.5);
      scrap.rotation.z = (Math.random() - 0.5) * 0.3;
      scene.add(scrap);
    }

    setSplashProgress(0.64);
    await yieldTask();
    if (disposed) return;

    // ====== OUTSKIRTS ZONES (Forest, Lakeside, Ruined Hilltop) ======
    // 1. Whispering Forest (West) — layered woodland trail, timber curbs, stepping stones & standing-stone glade
    const forestTrailMat = new THREE.MeshLambertMaterial({ color: 0x4d3e30 });
    const trailStoneMat1 = new THREE.MeshLambertMaterial({ color: 0x766b5d });
    const trailStoneMat2 = new THREE.MeshLambertMaterial({ color: 0x645a4d });
    const trailCurbMat = new THREE.MeshLambertMaterial({ color: 0x3f2b1b });

    // Layered non-z-fighting earthen trail beds with beveled corner transition
    const westTrail1 = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.04, 2.5), forestTrailMat);
    westTrail1.position.set(-22.3, 0.015, 0);
    westTrail1.receiveShadow = true;
    scene.add(westTrail1);
    const westTrailTurn = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.045, 10), forestTrailMat);
    westTrailTurn.position.set(-26.3, 0.018, 0.4);
    westTrailTurn.receiveShadow = true;
    scene.add(westTrailTurn);
    const westTrail2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.042, 7.6), forestTrailMat);
    westTrail2.position.set(-26.5, 0.02, 4.3);
    westTrail2.receiveShadow = true;
    scene.add(westTrail2);

    // Timber log border curbs along the forest trail
    const trailLogs: [number, number, number, number][] = [
      [-21.8, -1.35, 6.8, 0],
      [-21.5, 1.35, 6.2, 0],
      [-25.15, 4.2, 5.8, Math.PI / 2],
      [-27.85, 3.8, 6.4, Math.PI / 2],
    ];
    trailLogs.forEach(([lx, lz, len, rotY]) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.18), trailCurbMat);
      curb.position.set(lx, 0.07, lz);
      curb.rotation.y = rotY;
      curb.castShadow = true;
      scene.add(curb);
    });

    // Staggered voxel stepping stones along the forest trail
    const forestSteppingStones: [number, number, number, number][] = [
      [-18.8, -0.25, 0.75, 0.55], [-19.7, 0.3, 0.65, 0.5], [-20.7, -0.15, 0.8, 0.6],
      [-21.8, 0.25, 0.7, 0.55], [-22.9, -0.2, 0.75, 0.55], [-24.0, 0.2, 0.7, 0.5],
      [-25.1, -0.1, 0.75, 0.6], [-26.1, 0.2, 0.8, 0.65], [-26.6, 1.2, 0.65, 0.75],
      [-26.2, 2.2, 0.6, 0.7], [-26.7, 3.3, 0.7, 0.75], [-26.3, 4.4, 0.65, 0.7],
      [-26.8, 5.5, 0.7, 0.75], [-26.4, 6.6, 0.65, 0.65], [-27.1, 7.5, 0.75, 0.65],
    ];
    forestSteppingStones.forEach(([sx, sz, sw, sd], idx) => {
      const st = new THREE.Mesh(
        new THREE.BoxGeometry(sw, 0.055, sd),
        idx % 2 === 0 ? trailStoneMat1 : trailStoneMat2
      );
      st.position.set(sx, 0.042, sz);
      st.rotation.y = ((idx % 3) - 1) * 0.14;
      st.receiveShadow = true;
      scene.add(st);
    });

    // Multi-tiered mossy glade ring at (-28, 9) — elevated above trail to prevent z-fighting
    const clearingOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(4.8, 5.1, 0.05, 16),
      new THREE.MeshLambertMaterial({ color: 0x32572e })
    );
    clearingOuter.position.set(-28, 0.026, 9);
    clearingOuter.receiveShadow = true;
    scene.add(clearingOuter);
    const clearingInner = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.6, 0.055, 14),
      new THREE.MeshLambertMaterial({ color: 0x3e6b37 })
    );
    clearingInner.position.set(-28, 0.035, 9);
    clearingInner.receiveShadow = true;
    scene.add(clearingInner);

    // Ancient Standing-Stone Ring & glowing cyan runestones around the clearing edge
    const standingStoneMat = new THREE.MeshLambertMaterial({ color: 0x585c6a });
    const runeGlowMat = new THREE.MeshBasicMaterial({ color: 0x5ae2ff });
    const standingStoneAngles = [0.4, 1.35, 2.2, 3.1, 4.05, 5.65];
    standingStoneAngles.forEach((ang, idx) => {
      const rx = -28 + Math.cos(ang) * 4.35;
      const rz = 9 + Math.sin(ang) * 4.35;
      const sh = 1.15 + (idx % 3) * 0.35;
      const monolith = new THREE.Mesh(new THREE.BoxGeometry(0.55, sh, 0.42), standingStoneMat);
      monolith.position.set(rx, sh / 2, rz);
      monolith.rotation.y = -ang + Math.PI / 2;
      monolith.castShadow = true;
      scene.add(monolith);
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.45), runeGlowMat);
      rune.position.set(rx, sh * 0.58, rz);
      rune.rotation.y = -ang + Math.PI / 2;
      scene.add(rune);
      addCollider(rx - 0.4, rx + 0.4, rz - 0.4, rz + 0.4, "forest-monolith");
    });

    // Fallen mossy log beside the forest trail
    const fallenLog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 2.8, 7),
      trailCurbMat
    );
    fallenLog.position.set(-23.2, 0.24, -3.2);
    fallenLog.rotation.z = Math.PI / 2;
    fallenLog.rotation.y = 0.35;
    fallenLog.castShadow = true;
    scene.add(fallenLog);
    addCollider(-24.6, -21.8, -3.8, -2.6, "fallen-log");

    // Forest trees framing the trail & clearing (leaving trails walkable)
    const forestTrees: [number, number, "oak" | "pine", number][] = [
      [-21, -8, "pine", 4.0], [-26, -11, "oak", 3.4], [-32, -8, "pine", 4.3],
      [-33, -1, "oak", 3.5], [-34, 6, "pine", 4.4], [-33, 13, "oak", 3.6],
      [-26, 15, "pine", 4.1], [-21, 13, "oak", 3.2], [-22, 6, "pine", 3.6],
      [-31, -4, "pine", 3.8], [-29, -14, "pine", 4.2], [-35, -13, "oak", 3.8],
      [-35, 16, "pine", 4.4], [-23, 17, "pine", 3.9],
    ];
    forestTrees.forEach(([tx, tz, kind, th]) => {
      if (kind === "oak") addOak(tx, tz, th);
      else addPine(tx, tz, th);
    });
    // Forest undergrowth bushes
    addBush(-20.5, -3.2, 1.1);
    addBush(-24.5, -2.5, 0.9);
    addBush(-29.2, 2.2, 1.0);
    addBush(-23.5, 9.8, 1.1);
    addBush(-31.8, 10.5, 0.95);
    // Clearing lantern & warm atmospheric light + mushroom ring
    addLanternPost(-24.5, 8.2);
    const forestLight = new THREE.PointLight(0x66e8d4, 2.2, 16, 1.3);
    forestLight.position.set(-24.5, 3.2, 8.2);
    scene.add(forestLight);
    torchLights.push({ light: forestLight, baseIntensity: 2.2 });
    addMushroom(-29.5, 7.5, 1.1);
    addMushroom(-30.0, 9.8, 0.9);
    addMushroom(-27.2, 11.4, 1.0);
    addMushroom(-26.1, 10.6, 0.75);
    addMushroom(-29.0, 11.1, 0.85);

    setSplashProgress(0.69);
    await yieldTask();
    if (disposed) return;

    // 2. Moonlit Lakeside (East) — stone-bordered shore path, dock railings & rocky shoreline
    const eastTrail = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.04, 2.5), forestTrailMat);
    eastTrail.position.set(22.2, 0.015, 0);
    eastTrail.receiveShadow = true;
    scene.add(eastTrail);
    for (let i = 0; i < 7; i++) {
      const st = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.055, 0.6),
        i % 2 === 0 ? trailStoneMat1 : trailStoneMat2
      );
      st.position.set(18.8 + i * 1.1, 0.042, (i % 2 === 0 ? 1 : -1) * 0.25);
      st.rotation.y = (i % 3 - 1) * 0.12;
      st.receiveShadow = true;
      scene.add(st);
    }
    // Shoreline bank terrace & boulders
    const shoreBank = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.14, 24.5),
      new THREE.MeshLambertMaterial({ color: 0x4f483d })
    );
    shoreBank.position.set(27.1, 0.04, 0);
    shoreBank.receiveShadow = true;
    scene.add(shoreBank);
    addRockCluster(26.5, -6.5);
    addRockCluster(26.6, 6.8);
    // Lake water & dark lakebed with natural rocky cove borders
    const lakeBed = new THREE.Mesh(
      new THREE.BoxGeometry(12.4, 0.12, 24.4),
      new THREE.MeshLambertMaterial({ color: 0x162436 })
    );
    lakeBed.position.set(33, -0.02, 0);
    scene.add(lakeBed);
    const lakeWater = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.18, 23.2), waterMat);
    lakeWater.position.set(33, 0.06, 0);
    scene.add(lakeWater);
    // Rocky headland coves framing the north, south, and far east lake edges so water never looks like a bare box
    const coveRockMat = new THREE.MeshLambertMaterial({ color: 0x525663 });
    const lakeCoveRocks: [number, number, number, number, number][] = [
      [29.5, -11.8, 3.8, 0.55, 1.8],
      [34.2, -12.0, 4.6, 0.75, 2.0],
      [29.5, 11.8, 3.8, 0.55, 1.8],
      [34.2, 12.0, 4.6, 0.72, 2.0],
      [38.8, -7.5, 1.8, 0.85, 6.5],
      [39.0, 0, 1.6, 0.65, 7.5],
      [38.8, 7.5, 1.8, 0.85, 6.5],
    ];
    lakeCoveRocks.forEach(([rx, rz, rw, rh, rd]) => {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), coveRockMat);
      rock.position.set(rx, rh / 2 - 0.02, rz);
      rock.castShadow = true;
      scene.add(rock);
    });
    // Lily pads & night-blooming lotus blossoms on the lake
    const lakeLilyPositions: [number, number, boolean][] = [
      [29.2, -4.5, true], [30.1, -5.2, false], [31.5, -7.8, true],
      [29.4, 5.4, true], [30.5, 6.2, false], [32.4, 4.8, true],
      [34.5, -2.5, false], [35.2, 2.8, true],
    ];
    lakeLilyPositions.forEach(([lx, lz, hasBloom]) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.025, 7), lilyMat);
      pad.position.set(lx, 0.16, lz);
      scene.add(pad);
      if (hasBloom) {
        const bloom = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.09, 0.11),
          new THREE.MeshBasicMaterial({ color: 0xff99bb })
        );
        bloom.position.set(lx, 0.21, lz);
        scene.add(bloom);
      }
    });
    // Lake water colliders (leaving wooden pier x in [25.5, 31.5], z in [-1.4, 1.4] walkable)
    addCollider(27.2, 39, -12.5, -1.5, "lake-north");
    addCollider(27.2, 39, 1.5, 12.5, "lake-south");
    addCollider(31.6, 39, -1.5, 1.5, "lake-deep");
    // Lakeside wooden dock / pier with side rope bollards & cargo crate
    const lakeDockDeck = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 0.16, 2.4),
      new THREE.MeshLambertMaterial({ color: 0x624024 })
    );
    lakeDockDeck.position.set(28.5, 0.24, 0);
    lakeDockDeck.receiveShadow = true;
    scene.add(lakeDockDeck);
    for (const px of [26.2, 28.5, 30.8]) {
      for (const pz of [-1.0, 1.0]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.72, 0.18),
          new THREE.MeshLambertMaterial({ color: 0x452b16 })
        );
        post.position.set(px, 0.24, pz);
        scene.add(post);
      }
    }
    addLanternPost(26.0, -1.7);
    const lakesideLight = new THREE.PointLight(0xffbb66, 2.1, 16, 1.3);
    lakesideLight.position.set(26.0, 3.2, -1.7);
    scene.add(lakesideLight);
    torchLights.push({ light: lakesideLight, baseIntensity: 2.1 });
    addBench(25.2, 3.2, -Math.PI / 2);
    // Moored rowboat on the lakeside
    const lakeBoatGroup = new THREE.Group();
    const lBoatHull = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.28, 2.1),
      new THREE.MeshLambertMaterial({ color: 0x6a4428 })
    );
    lakeBoatGroup.add(lBoatHull);
    const lBoatBench = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.08, 0.35),
      new THREE.MeshLambertMaterial({ color: 0x825836 })
    );
    lBoatBench.position.y = 0.16;
    lakeBoatGroup.add(lBoatBench);
    lakeBoatGroup.position.set(30.6, 0.18, 2.6);
    lakeBoatGroup.rotation.y = 0.22;
    scene.add(lakeBoatGroup);
    // Lakeside trees & reeds
    addBirch(22, -7, 3.2);
    addOak(22, 8, 3.4);
    addPine(24, -11, 3.6);
    addBirch(24, 11, 2.8);

    await yieldTask();
    if (disposed) return;

    // 3. Ruined Hilltop (North)
    // Weathered stone flagstones on the hilltop plateau leading from top of stairs (z=-23) to the Ancient Altar (z=-31)
    const ruinStoneMat = new THREE.MeshLambertMaterial({ color: 0x656478 });
    const ruinMossMat = new THREE.MeshLambertMaterial({ color: 0x3b633c });
    for (let fz = -23.5; fz >= -29.8; fz -= 1.25) {
      const flagstone = new THREE.Mesh(
        new THREE.BoxGeometry(1.8 + (Math.abs(Math.round(fz)) % 2) * 0.4, 0.05, 0.85),
        ruinStoneMat
      );
      flagstone.position.set(((Math.round(fz * 2) % 3) - 1) * 0.15, 0.625, fz);
      flagstone.receiveShadow = true;
      scene.add(flagstone);
    }
    const addRuinPillar = (rx: number, rz: number, rh: number) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, rh, 0.9), ruinStoneMat);
      pillar.position.set(rx, 0.6 + rh / 2, rz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
      const mossCap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), ruinMossMat);
      mossCap.position.set(rx, 0.6 + rh + 0.07, rz);
      scene.add(mossCap);
      addCollider(rx - 0.5, rx + 0.5, rz - 0.5, rz + 0.5, "ruin-pillar");
    };
    addRuinPillar(-4.5, -26.5, 3.2);
    addRuinPillar(-4.5, -30.5, 2.4);
    addRuinPillar(4.5, -30.5, 3.5);
    addRuinPillar(6.5, -25.5, 1.8);
    // Broken lintel bridging west ruin pillars
    const ruinLintel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 4.9), ruinStoneMat);
    ruinLintel.position.set(-4.5, 0.6 + 2.8, -28.5);
    ruinLintel.rotation.x = 0.16;
    scene.add(ruinLintel);
    // Ancient altar stone with glowing arcane rune inlay
    const altar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 1.2), ruinStoneMat);
    altar.position.set(0, 0.6 + 0.425, -31.0);
    altar.castShadow = true;
    scene.add(altar);
    const altarRune = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.06, 0.6),
      new THREE.MeshBasicMaterial({ color: 0x5ae2ff })
    );
    altarRune.position.set(0, 0.6 + 0.86, -31.0);
    scene.add(altarRune);
    addCollider(-1.1, 1.1, -31.7, -30.3, "ruin-altar");
    // Hilltop Campfire (at 3.2, 0.6, -26.8)
    const hillCampfireGroup = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.24), ruinStoneMat);
      st.position.set(Math.cos(a) * 0.45, 0.09, Math.sin(a) * 0.45);
      st.rotation.y = a;
      hillCampfireGroup.add(st);
    }
    const hillFireMat = new THREE.MeshBasicMaterial({ color: 0xff7722 });
    const hillFlame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.26), hillFireMat);
    hillFlame.position.set(0, 0.26, 0);
    hillCampfireGroup.add(hillFlame);
    hillCampfireGroup.position.set(3.2, 0.6, -26.8);
    scene.add(hillCampfireGroup);
    addCollider(2.6, 3.8, -27.4, -26.2, "hill-campfire");
    const hillCampLight = new THREE.PointLight(0xff7733, 2.8, 12, 1.4);
    hillCampLight.position.set(3.2, 1.6, -26.8);
    scene.add(hillCampLight);
    torchLights.push({ light: hillCampLight, baseIntensity: 2.8 });
    // Hilltop perimeter pines seated cleanly atop the y=0.6 plateau
    addPine(-9, -25, 3.8, 0.6);
    addPine(9, -25, 3.6, 0.6);
    addOak(-9, -31.8, 3.2, 0.6);
    addPine(9, -31.8, 3.8, 0.6);
    // Hilltop cliff colliders & stone rim curbs (aligned cleanly to plateau z in [-34.2, -22.6])
    const addHillCurb = (cx: number, cz: number, cw: number, cd: number) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.28, cd), ruinStoneMat);
      curb.position.set(cx, 0.74, cz);
      curb.castShadow = true;
      curb.receiveShadow = true;
      scene.add(curb);
    };
    addHillCurb(-7.75, -22.75, 10.9, 0.5);
    addHillCurb(7.75, -22.75, 10.9, 0.5);
    addHillCurb(-13.0, -28.4, 0.5, 11.8);
    addHillCurb(13.0, -28.4, 0.5, 11.8);
    addHillCurb(0, -34.0, 26.2, 0.6);
    addCollider(-13.5, -2.2, -23.0, -22.2, "hill-cliff-sw");
    addCollider(2.2, 13.5, -23.0, -22.2, "hill-cliff-se");
    addCollider(-13.5, -12.7, -34.5, -22.2, "hill-cliff-w");
    addCollider(12.7, 13.5, -34.5, -22.2, "hill-cliff-e");

    setSplashProgress(0.75);
    await yieldTask();
    if (disposed) return;

    // ====== VILLAGERS (8 idle & patrolling townsfolk) ======
    interface VillagerRuntime {
      def: VillagerDef;
      group: THREE.Group;
      legL: THREE.Mesh;
      legR: THREE.Mesh;
      x: number;
      z: number;
      targetIdx: 0 | 1;
      pauseTimer: number;
      walkPhase: number;
    }
    const villagerRuntimes: VillagerRuntime[] = VILLAGERS.map((v) => {
      const vGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.72, 0.32),
        new THREE.MeshLambertMaterial({ color: v.tunicColor })
      );
      body.position.y = 0.86;
      body.castShadow = true;
      vGroup.add(body);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.32, 0.32),
        new THREE.MeshLambertMaterial({ color: v.skinColor })
      );
      head.position.y = 1.38;
      vGroup.add(head);
      const hat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.23, 0.14, 6),
        new THREE.MeshLambertMaterial({ color: v.hatColor })
      );
      hat.position.y = 1.58;
      vGroup.add(hat);
      const vLegMat = new THREE.MeshLambertMaterial({ color: 0x352820 });
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.2), vLegMat);
      legL.position.set(-0.11, 0.25, 0);
      vGroup.add(legL);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.2), vLegMat);
      legR.position.set(0.11, 0.25, 0);
      vGroup.add(legR);

      if (v.isGreeter) {
        const badge = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.12, 0),
          new THREE.MeshBasicMaterial({ color: 0xffdd55 })
        );
        badge.position.set(0, 2.05, 0);
        vGroup.add(badge);
      }

      const startY = getGroundElevation(v.x, v.z);
      vGroup.position.set(v.x, startY, v.z);
      vGroup.rotation.y = v.rotY;
      scene.add(vGroup);
      return {
        def: v,
        group: vGroup,
        legL,
        legR,
        x: v.x,
        z: v.z,
        targetIdx: 1,
        pauseTimer: 0,
        walkPhase: Math.random() * Math.PI * 2,
      };
    });

    // ====== RAIN BARRELS (catchment barrels near buildings) ======
    const rainBarrelMat = new THREE.MeshLambertMaterial({ color: 0x4a3a2a });
    const addRainBarrel = (x: number, z: number) => {
      const rb = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.8, 8), rainBarrelMat);
      rb.position.set(x, 0.4, z);
      rb.castShadow = true;
      scene.add(rb);
      // Water inside
      const rbWater = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.25, 0.05, 8),
        new THREE.MeshLambertMaterial({ color: 0x3355aa, transparent: true, opacity: 0.5 })
      );
      rbWater.position.set(x, 0.75, z);
      scene.add(rbWater);
    };
    addRainBarrel(-10.8, 10);
    addRainBarrel(11.8, -1.5);
    addRainBarrel(-11.2, -4.5);
    addRainBarrel(9.5, -12);

    // ====== PLAYER (ROGUE) ======
    const playerGroup = new THREE.Group();

    // Subtle ground highlight ring so player silhouette pops against dark cobblestones
    const playerAuraMat = new THREE.MeshBasicMaterial({
      color: 0xf0c248,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    const playerAura = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.58, 16), playerAuraMat);
    playerAura.rotation.x = -Math.PI / 2;
    playerAura.position.y = 0.09;
    playerGroup.add(playerAura);

    // Legs (dark leather boots)
    const legMat = new THREE.MeshLambertMaterial({ color: 0x3a2418 });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.3), legMat);
    legL.position.set(-0.15, 0.25, 0);
    playerGroup.add(legL);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.3), legMat);
    legR.position.set(0.15, 0.25, 0);
    playerGroup.add(legR);

    // Body (slate-navy leather tunic for crisp silhouette contrast)
    const playerBodyMat = new THREE.MeshLambertMaterial({ color: 0x3a4864 });
    const playerBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.8, 0.42), playerBodyMat);
    playerBody.position.y = 0.8;
    playerGroup.add(playerBody);

    // Warm crimson-gold adventurer scarf/collar so character reads sharply at all zoom levels
    const scarfMat = new THREE.MeshLambertMaterial({ color: 0xd9483b });
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.48), scarfMat);
    scarf.position.y = 1.17;
    playerGroup.add(scarf);

    // Belt
    const beltMat = new THREE.MeshLambertMaterial({ color: 0x5c3c24 });
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.46), beltMat);
    belt.position.y = 0.55;
    playerGroup.add(belt);
    // Belt buckle
    const buckleMat = new THREE.MeshLambertMaterial({ color: 0xf0c248 });
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.04), buckleMat);
    buckle.position.set(0, 0.55, 0.24);
    playerGroup.add(buckle);

    // Head
    const playerHeadMat = new THREE.MeshLambertMaterial({ color: 0xffd59e });
    const playerHead = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), playerHeadMat);
    playerHead.position.y = 1.45;
    playerGroup.add(playerHead);

    // Hood (rogue hood - slate cloak with gold trim)
    const cloakHoodMat = new THREE.MeshLambertMaterial({ color: 0x283044 });
    // Hood top
    const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.62), cloakHoodMat);
    hoodTop.position.y = 1.8;
    playerGroup.add(hoodTop);
    // Hood sides
    const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.12), cloakHoodMat);
    hoodBack.position.set(0, 1.5, -0.3);
    playerGroup.add(hoodBack);
    // Hood front edge (gold trim)
    const hoodFront = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.06), buckleMat);
    hoodFront.position.set(0, 1.69, 0.3);
    playerGroup.add(hoodFront);

    // Cape (flowing behind, crimson-lined dark cloak)
    const capeMat = new THREE.MeshLambertMaterial({ color: 0x2b354d });
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.9, 0.08), capeMat);
    cape.position.set(0, 0.75, -0.26);
    playerGroup.add(cape);

    // Dagger (right hand) - blade + handle
    const bladeMat = new THREE.MeshLambertMaterial({ color: 0xe6e8f4 });
    const handleMat = new THREE.MeshLambertMaterial({ color: 0x5c3c24 });
    // Right dagger
    const rBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.04), bladeMat);
    rBlade.position.set(0.42, 0.75, 0.1);
    rBlade.rotation.z = -0.3;
    playerGroup.add(rBlade);
    const rHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.06), handleMat);
    rHandle.position.set(0.4, 0.55, 0.1);
    rHandle.rotation.z = -0.3;
    playerGroup.add(rHandle);
    // Left dagger
    const lBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.04), bladeMat);
    lBlade.position.set(-0.42, 0.75, 0.1);
    lBlade.rotation.z = 0.3;
    playerGroup.add(lBlade);
    const lHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, 0.06), handleMat);
    lHandle.position.set(-0.4, 0.55, 0.1);
    lHandle.rotation.z = 0.3;
    playerGroup.add(lHandle);

    // Eyes (small glowing points under the hood)
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x7cffb2 });
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.02), eyeMat);
    eyeL.position.set(-0.1, 1.5, 0.26);
    playerGroup.add(eyeL);
    const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.02), eyeMat);
    eyeR.position.set(0.1, 1.5, 0.26);
    playerGroup.add(eyeR);

    // Personal subtle rim light so player always remains legible in dark shadows
    const playerRimLight = new THREE.PointLight(0xdce6ff, 1.55, 6.2, 1.35);
    playerRimLight.position.set(0.4, 2.3, 0.5);
    playerGroup.add(playerRimLight);

    // GPU-native golden X-ray silhouette: draws ONLY when player is occluded behind tall walls/towers
    const silhouetteMat = new THREE.MeshBasicMaterial({
      color: 0xf4c855,
      transparent: true,
      opacity: 0.42,
      depthTest: true,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
    });
    const silhouetteBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.65, 0.52), silhouetteMat);
    silhouetteBody.position.set(0, 0.92, 0);
    silhouetteBody.renderOrder = 25;
    playerGroup.add(silhouetteBody);

    playerGroup.position.copy(playerPosRef.current);
    playerGroup.castShadow = true;
    scene.add(playerGroup);

    // ====== COMPANION FAMILIAR (Arcane Pixel Owl) ======
    const familiarGroup = new THREE.Group();
    const familiarBodyMat = new THREE.MeshLambertMaterial({ color: 0x6b58a6 });
    const familiarWingMat = new THREE.MeshLambertMaterial({ color: 0x8b76c8 });
    const familiarEyeMat = new THREE.MeshBasicMaterial({ color: 0xffd15c });
    const familiarBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.28), familiarBodyMat);
    familiarGroup.add(familiarBody);
    const familiarBelly = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.04), new THREE.MeshLambertMaterial({ color: 0xe8dfc8 }));
    familiarBelly.position.set(0, -0.02, 0.14);
    familiarGroup.add(familiarBelly);
    const familiarEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), familiarEyeMat);
    familiarEyeL.position.set(-0.07, 0.07, 0.14);
    familiarGroup.add(familiarEyeL);
    const familiarEyeR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), familiarEyeMat);
    familiarEyeR.position.set(0.07, 0.07, 0.14);
    familiarGroup.add(familiarEyeR);
    const familiarBeak = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.06), familiarEyeMat);
    familiarBeak.position.set(0, 0.02, 0.16);
    familiarGroup.add(familiarBeak);
    const famWingL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.18), familiarWingMat);
    famWingL.position.set(-0.24, 0.02, 0);
    familiarGroup.add(famWingL);
    const famWingR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.18), familiarWingMat);
    famWingR.position.set(0.24, 0.02, 0);
    familiarGroup.add(famWingR);
    familiarGroup.position.set(playerPosRef.current.x + 0.9, 1.5, playerPosRef.current.z + 0.9);
    scene.add(familiarGroup);

    // ====== 5 HIDDEN SECRETS (world pickups) ======
    const secretItems: {
      def: SecretFindDef;
      group: THREE.Group;
      accent: THREE.Mesh;
      ring: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
    }[] = [];
    const secretRingGeo = new THREE.RingGeometry(0.45, 0.58, 12);
    for (const def of SECRET_FINDS) {
      const sGroup = new THREE.Group();
      sGroup.position.set(def.x, def.y, def.z);
      let accent: THREE.Mesh;
      if (def.id === "tavern-coin") {
        accent = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, 0.08, 10),
          new THREE.MeshBasicMaterial({ color: 0xf7c948 })
        );
        accent.rotation.x = Math.PI / 2;
        sGroup.add(accent);
      } else if (def.id === "stray-cat") {
        const catBlack = new THREE.MeshLambertMaterial({ color: 0x1d1d26 });
        const catWhite = new THREE.MeshLambertMaterial({ color: 0xf0ece0 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.62), catBlack);
        body.position.y = 0.22;
        sGroup.add(body);
        const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.1), catWhite);
        chest.position.set(0, 0.2, 0.29);
        sGroup.add(chest);
        const catHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.28), catBlack);
        catHead.position.set(0, 0.44, 0.2);
        sGroup.add(catHead);
        const earGeo = new THREE.BoxGeometry(0.08, 0.1, 0.08);
        const earL = new THREE.Mesh(earGeo, catBlack);
        earL.position.set(-0.1, 0.6, 0.2);
        sGroup.add(earL);
        const earR = new THREE.Mesh(earGeo, catBlack);
        earR.position.set(0.1, 0.6, 0.2);
        sGroup.add(earR);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), catWhite);
        tail.position.set(0, 0.34, -0.32);
        tail.rotation.x = -0.5;
        sGroup.add(tail);
        accent = tail;
        const catEyes = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.05, 0.03),
          new THREE.MeshBasicMaterial({ color: 0x62f59a })
        );
        catEyes.position.set(0, 0.45, 0.34);
        sGroup.add(catEyes);
      } else if (def.id === "forest-shard") {
        accent = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          new THREE.MeshBasicMaterial({ color: 0x5ae2ff })
        );
        accent.position.y = 0.2;
        sGroup.add(accent);
      } else if (def.id === "lakeside-bottle") {
        accent = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.2, 0.48, 8),
          new THREE.MeshBasicMaterial({ color: 0x5be3b8 })
        );
        accent.rotation.z = 0.45;
        accent.position.y = 0.15;
        sGroup.add(accent);
      } else {
        // Ruins treasure chest
        const chestBase = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.45, 0.55),
          new THREE.MeshLambertMaterial({ color: 0x6b4122 })
        );
        chestBase.position.y = 0.22;
        sGroup.add(chestBase);
        accent = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.16, 0.58),
          new THREE.MeshBasicMaterial({ color: 0xf4c542 })
        );
        accent.position.y = 0.38;
        sGroup.add(accent);
      }
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffdc66,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      });
      const ring = new THREE.Mesh(secretRingGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      sGroup.add(ring);
      scene.add(sGroup);
      secretItems.push({ def, group: sGroup, accent, ring, ringMat });
    }

    setSplashProgress(0.82);
    await yieldTask();
    if (disposed) return;

    // ====== WALK-IN INTERIORS (Tavern & Wizard's Tower Cutaway Rooms) ======
    const tavernInteriorColliders: ColliderBox[] = [];
    const wizardInteriorColliders: ColliderBox[] = [];
    const tavernRoomGroup = new THREE.Group();
    tavernRoomGroup.name = "interior-tavern-room";
    tavernRoomGroup.visible = false;
    scene.add(tavernRoomGroup);

    const wizardRoomGroup = new THREE.Group();
    wizardRoomGroup.name = "interior-wizard-room";
    wizardRoomGroup.visible = false;
    scene.add(wizardRoomGroup);

    const buildInteriorShell = (
      roomGroup: THREE.Group,
      cx: number,
      cz: number,
      floorColor: number,
      wallColor: number,
      trimColor: number,
      rugColor: number
    ) => {
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.3, 7.8),
        new THREE.MeshLambertMaterial({ color: floorColor })
      );
      floor.position.set(cx, -0.15, cz);
      floor.receiveShadow = true;
      roomGroup.add(floor);

      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 4.2, 0.35),
        new THREE.MeshLambertMaterial({ color: wallColor })
      );
      backWall.position.set(cx, 2.1, cz - 3.9);
      roomGroup.add(backWall);

      const leftWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 4.2, 7.8),
        new THREE.MeshLambertMaterial({ color: trimColor })
      );
      leftWall.position.set(cx - 4.6, 2.1, cz);
      roomGroup.add(leftWall);

      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.04, 3.6),
        new THREE.MeshLambertMaterial({ color: rugColor })
      );
      rug.position.set(cx, 0.02, cz + 0.6);
      roomGroup.add(rug);

      const exitMat = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.06, 1.0),
        new THREE.MeshBasicMaterial({ color: 0xf0c248 })
      );
      exitMat.position.set(cx, 0.03, cz + 3.0);
      roomGroup.add(exitMat);

      // Clear wooden threshold posts framing the south exit doorway
      const doorFrameMat = new THREE.MeshLambertMaterial({ color: 0x5c3e26 });
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 0.22), doorFrameMat);
        post.position.set(cx + side * 1.05, 0.625, cz + 3.55);
        roomGroup.add(post);
      }

      // Soft warm SE bounce fill inside cutaway room so left wall never black-crushes
      const roomBounceLight = new THREE.PointLight(0xc8bae8, 2.2, 16, 1.1);
      roomBounceLight.position.set(cx + 3.4, 3.6, cz + 3.0);
      roomGroup.add(roomBounceLight);
    };

    const clickableInteriorMeshes: THREE.Object3D[] = [];

    // --- 1) The Tavern Interior centered at (0, 0, 72) ---
    buildInteriorShell(tavernRoomGroup, 0, 72, 0x5c3c24, 0x6f4b2f, 0x5d4129, 0x7b2d2d);
    const tavernHearthLight = new THREE.PointLight(0xff9a44, 4.4, 15, 1.2);
    tavernHearthLight.position.set(-2.4, 2.2, 71.2);
    tavernRoomGroup.add(tavernHearthLight);

    const tavernDossierLabel = createWorldLabelSprite({
      emoji: "📖",
      title: "Open Bio & Experience",
      accentHex: "#ff9944",
      worldScale: 0.72,
    });
    tavernDossierLabel.sprite.position.set(-2.0, 2.35, 70.1);
    tavernDossierLabel.sprite.userData = { clickInteriorAction: "tavern" };
    tavernLabelsGroup.add(tavernDossierLabel.sprite);
    clickableInteriorMeshes.push(tavernDossierLabel.sprite);

    const tavernExitLabel = createWorldLabelSprite({
      emoji: "🚪",
      title: "Exit to Town",
      accentHex: "#f0c248",
      worldScale: 0.62,
    });
    tavernExitLabel.sprite.position.set(0, 1.65, 75.0);
    tavernExitLabel.sprite.userData = { clickInteriorAction: "exit" };
    tavernLabelsGroup.add(tavernExitLabel.sprite);
    clickableInteriorMeshes.push(tavernExitLabel.sprite);
    const barCounter = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.1, 1.0),
      new THREE.MeshLambertMaterial({ color: 0x3b2414 })
    );
    barCounter.position.set(2.2, 0.55, 69.8);
    tavernRoomGroup.add(barCounter);
    // Back-bar shelving & ale casks behind the counter
    const backShelf = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.2, 0.45),
      new THREE.MeshLambertMaterial({ color: 0x4a2e1b })
    );
    backShelf.position.set(2.2, 1.3, 68.55);
    tavernRoomGroup.add(backShelf);
    for (let bi = 0; bi < 5; bi++) {
      const bottle = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.34, 0.18),
        new THREE.MeshBasicMaterial({ color: [0x55dd88, 0xffaa33, 0xe05555, 0x66bbff, 0xf4c855][bi] })
      );
      bottle.position.set(1.1 + bi * 0.55, 1.65, 68.75);
      tavernRoomGroup.add(bottle);
    }
    // Guest table & tankards on the east side of the tavern room
    const guestTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.78, 1.2),
      new THREE.MeshLambertMaterial({ color: 0x6b4426 })
    );
    guestTable.position.set(2.8, 0.39, 73.0);
    tavernRoomGroup.add(guestTable);
    tavernInteriorColliders.push({ minX: 1.9, maxX: 3.7, minZ: 72.3, maxZ: 73.7, label: "tavern-table" });
    tavernInteriorColliders.push({ minX: 0.4, maxX: 4.0, minZ: 69.2, maxZ: 70.4, label: "tavern-bar" });

    const dossierDesk = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.9, 1.2),
      new THREE.MeshLambertMaterial({ color: 0x7a5230 })
    );
    dossierDesk.position.set(-2.0, 0.45, 70.1);
    tavernRoomGroup.add(dossierDesk);
    const dossierBook = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.14, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xf4c855 })
    );
    dossierBook.position.set(-2.0, 0.96, 70.1);
    tavernRoomGroup.add(dossierBook);
    const deskCandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.26, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xffe082 })
    );
    deskCandle.position.set(-2.65, 1.03, 69.85);
    tavernRoomGroup.add(deskCandle);
    tavernInteriorColliders.push({ minX: -3.0, maxX: -1.0, minZ: 69.5, maxZ: 70.7, label: "tavern-desk" });

    const tavernHearth = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.6, 1.1),
      new THREE.MeshLambertMaterial({ color: 0x4a4552 })
    );
    tavernHearth.position.set(-4.1, 1.3, 72.2);
    tavernRoomGroup.add(tavernHearth);
    const hearthChimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.6, 0.8),
      new THREE.MeshLambertMaterial({ color: 0x3d3944 })
    );
    hearthChimney.position.set(-4.2, 3.3, 72.2);
    tavernRoomGroup.add(hearthChimney);
    const hearthEmbers = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.4, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xff7722 })
    );
    hearthEmbers.position.set(-3.75, 0.3, 72.2);
    tavernRoomGroup.add(hearthEmbers);
    tavernInteriorColliders.push({ minX: -4.4, maxX: -3.4, minZ: 71.7, maxZ: 72.7, label: "tavern-hearth" });

    // --- 2) Wizard's Tower Interior centered at (32, 0, 72) ---
    buildInteriorShell(wizardRoomGroup, 32, 72, 0x2f2b4b, 0x463d6b, 0x3b335c, 0x3c527a);
    const wizardOrbLight = new THREE.PointLight(0xb288ff, 4.2, 15, 1.2);
    wizardOrbLight.position.set(32, 2.5, 70.4);
    wizardRoomGroup.add(wizardOrbLight);

    const wizardTomeLabel = createWorldLabelSprite({
      emoji: "🔮",
      title: "Open Skills & Stack",
      accentHex: "#bb88ff",
      worldScale: 0.72,
    });
    wizardTomeLabel.sprite.position.set(32, 2.85, 70.2);
    wizardTomeLabel.sprite.userData = { clickInteriorAction: "wizard" };
    wizardLabelsGroup.add(wizardTomeLabel.sprite);
    clickableInteriorMeshes.push(wizardTomeLabel.sprite);

    const wizardExitLabel = createWorldLabelSprite({
      emoji: "🚪",
      title: "Exit to Town",
      accentHex: "#f0c248",
      worldScale: 0.62,
    });
    wizardExitLabel.sprite.position.set(32, 1.65, 75.0);
    wizardExitLabel.sprite.userData = { clickInteriorAction: "exit" };
    wizardLabelsGroup.add(wizardExitLabel.sprite);
    clickableInteriorMeshes.push(wizardExitLabel.sprite);
    const orbPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.7, 1.1, 8),
      new THREE.MeshLambertMaterial({ color: 0x4b446e })
    );
    orbPedestal.position.set(32, 0.55, 70.2);
    wizardRoomGroup.add(orbPedestal);
    const orbRuneFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.55, 0.04, 12),
      new THREE.MeshBasicMaterial({ color: 0x7744cc })
    );
    orbRuneFloor.position.set(32, 0.025, 70.2);
    wizardRoomGroup.add(orbRuneFloor);
    const interiorScryOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshBasicMaterial({ color: 0xbb77ff })
    );
    interiorScryOrb.position.set(32, 1.65, 70.2);
    wizardRoomGroup.add(interiorScryOrb);
    wizardInteriorColliders.push({ minX: 31.3, maxX: 32.7, minZ: 69.5, maxZ: 70.9, label: "wizard-pedestal" });

    const bookshelf = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.4, 0.75),
      new THREE.MeshLambertMaterial({ color: 0x513826 })
    );
    bookshelf.position.set(34.6, 1.2, 68.7);
    wizardRoomGroup.add(bookshelf);
    // Colorful arcane tome spines on the Wizard's bookshelf
    for (let ti = 0; ti < 6; ti++) {
      const spine = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.42, 0.22),
        new THREE.MeshBasicMaterial({ color: [0x5ae2ff, 0xf4c855, 0xff66aa, 0x62f59a, 0xbb77ff, 0xff8844][ti] })
      );
      spine.position.set(33.6 + ti * 0.38, 1.5 + (ti % 2) * 0.48, 69.08);
      wizardRoomGroup.add(spine);
    }
    // Alchemist workbench on the west wall of the Wizard's study
    const alchemyTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.88, 2.2),
      new THREE.MeshLambertMaterial({ color: 0x4b3526 })
    );
    alchemyTable.position.set(28.6, 0.44, 71.2);
    wizardRoomGroup.add(alchemyTable);
    const alchemyFlask = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.36, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x55eeaa })
    );
    alchemyFlask.position.set(28.7, 1.04, 70.8);
    wizardRoomGroup.add(alchemyFlask);
    wizardInteriorColliders.push({ minX: 27.9, maxX: 29.4, minZ: 70.0, maxZ: 72.4, label: "wizard-alchemy" });
    wizardInteriorColliders.push({ minX: 33.2, maxX: 36.0, minZ: 68.4, maxZ: 69.4, label: "wizard-bookshelf" });

    // ====== GENTLE ATMOSPHERIC RAIN (lightweight single Points pass) ======
    const rainCount = 96;
    const rainGeo = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 34;
      rainPositions[i * 3 + 1] = Math.random() * 14 + 1;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0x8cc8ff,
      size: 0.22,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // ====== LIGHTING (high-readability moonlit night mood calibrated for office monitors) ======
    const ambient = new THREE.AmbientLight(0x7688d0, 1.38);
    scene.add(ambient);

    // Moonlight — crisp cool key light with widened shadow coverage across town & outskirts
    const moon = new THREE.DirectionalLight(0xd0e2ff, 2.05);
    moon.position.set(-14, 30, 12);
    moon.castShadow = true;
    moon.shadow.mapSize.width = 1024;
    moon.shadow.mapSize.height = 1024;
    moon.shadow.camera.near = 0.5;
    moon.shadow.camera.far = 85;
    moon.shadow.camera.left = -36;
    moon.shadow.camera.right = 36;
    moon.shadow.camera.top = 36;
    moon.shadow.camera.bottom = -36;
    scene.add(moon);

    // Warm SE camera-side fill so East walls, doorways, and characters stay crisp without black-crush
    const fill = new THREE.DirectionalLight(0xa898e0, 1.05);
    fill.position.set(16, 16, 14);
    scene.add(fill);

    // Central warm plaza point light
    const plazaWarmLight = new THREE.PointLight(0xffb454, 1.9, 36, 1.0);
    plazaWarmLight.position.set(0, 6.2, 2);
    scene.add(plazaWarmLight);
    torchLights.push({ light: plazaWarmLight, baseIntensity: 1.9 });

    // Forge fire glow
    const forgeFire = new THREE.PointLight(0xff6622, 4, 12, 1.2);
    forgeFire.position.set(-9, 2, -2);
    scene.add(forgeFire);
    torchLights.push({ light: forgeFire, baseIntensity: 4 });

    // ====== PARTICLES (fireflies across town & forest clearing) ======
    const particleCount = 85;
    const particleGeo = new THREE.BufferGeometry();
    const pPositions = new Float32Array(particleCount * 3);
    const pSpeeds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      if (i >= 60) {
        // Extra golden fireflies clustering in the Whispering Forest clearing
        pPositions[i * 3] = -28 + (Math.random() - 0.5) * 12;
        pPositions[i * 3 + 1] = Math.random() * 3.2 + 0.5;
        pPositions[i * 3 + 2] = 7 + (Math.random() - 0.5) * 14;
      } else {
        pPositions[i * 3] = (Math.random() - 0.5) * 44;
        pPositions[i * 3 + 1] = Math.random() * 4 + 0.5;
        pPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      }
      pSpeeds[i] = Math.random() * 0.5 + 0.2;
    }
    particleGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));

    const particleMat = new THREE.PointsMaterial({
      color: 0xffcc44,
      size: 0.25,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    scene.add(new THREE.Points(particleGeo, particleMat));

    // ====== MOONLIT WOODLAND & RUINS MOTE PARTICLES (ground-level, never projects as sky stars over terrain) ======
    const starCount = 72;
    const starGeo = new THREE.BufferGeometry();
    const sPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      if (i < 28) {
        // Whispering Forest glade & trail cyan-emerald motes
        sPositions[i * 3] = -26 + (Math.random() - 0.5) * 16;
        sPositions[i * 3 + 1] = 0.7 + Math.random() * 2.6;
        sPositions[i * 3 + 2] = 4 + (Math.random() - 0.5) * 18;
      } else if (i < 50) {
        // Moonlit Lakeside shimmer motes
        sPositions[i * 3] = 27 + (Math.random() - 0.5) * 14;
        sPositions[i * 3 + 1] = 0.6 + Math.random() * 2.4;
        sPositions[i * 3 + 2] = (Math.random() - 0.5) * 20;
      } else {
        // Ruined Hilltop arcane motes
        sPositions[i * 3] = (Math.random() - 0.5) * 18;
        sPositions[i * 3 + 1] = 1.1 + Math.random() * 2.8;
        sPositions[i * 3 + 2] = -28 + (Math.random() - 0.5) * 10;
      }
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(sPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x9ee8ff,
      size: 0.2,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    scene.add(new THREE.Points(starGeo, starMat));

    setSplashProgress(0.88);
    await yieldTask();
    if (disposed) return;

    // ====== STATIC GEOMETRY BATCHING & ZONE VISIBILITY GROUPS ======
    markDynamicSubtree(playerGroup);
    markDynamicSubtree(familiarGroup);
    for (const vr of villagerRuntimes) markDynamicSubtree(vr.group);
    for (const item of secretItems) markDynamicSubtree(item.group);
    for (const b of beacons) {
      markDynamicSubtree(b.mesh);
      markDynamicSubtree(b.glow);
    }
    for (const crystal of crystals) markDynamicSubtree(crystal);
    for (const cube of fireCubes) markDynamicSubtree(cube);
    markDynamicSubtree(magicCircle);
    markDynamicSubtree(innerCircle);
    markDynamicSubtree(lakeBoatGroup);
    markDynamicSubtree(hillFlame);
    markDynamicSubtree(hearthEmbers);
    markDynamicSubtree(wireSculpture);
    markDynamicSubtree(interiorScryOrb);

    const outdoorWorldGroup = new THREE.Group();
    outdoorWorldGroup.name = "outdoor-world-group";
    const keepAtSceneRoot = new Set<THREE.Object3D>([
      playerGroup,
      familiarGroup,
      tavernRoomGroup,
      wizardRoomGroup,
      rainPoints,
    ]);
    for (const child of [...scene.children]) {
      if (keepAtSceneRoot.has(child) || child instanceof THREE.Light) continue;
      outdoorWorldGroup.add(child);
    }
    scene.add(outdoorWorldGroup);

    batchStaticMeshes(outdoorWorldGroup, outdoorWorldGroup, 18);
    await yieldTask();
    if (disposed) return;

    batchStaticMeshes(tavernRoomGroup, tavernRoomGroup, 18);
    batchStaticMeshes(wizardRoomGroup, wizardRoomGroup, 18);

    setSplashProgress(0.94);
    await yieldTask();
    if (disposed) return;

    // ====== INPUT ======
    const MOVE_KEYS = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
    const isTextInput = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable);
    const isControlElement = (target: EventTarget | null) =>
      target instanceof HTMLElement && (target.tagName === "BUTTON" || target.tagName === "A");

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (modalOpenRef.current) return;
      if (isTextInput(e.target)) return;

      const key = e.key.toLowerCase();
      if (MOVE_KEYS.has(key)) {
        // Prevent browser scroll / Firefox Quick Find even if a HUD button retained focus
        e.preventDefault();
        if (isControlElement(e.target)) {
          (e.target as HTMLElement).blur();
        }
        keysRef.current.add(key);
        return;
      }

      if (key === "e") {
        e.preventDefault();
        if (isControlElement(e.target)) {
          (e.target as HTMLElement).blur();
        }
        if (!e.repeat) {
          handleInteract();
        }
        return;
      }

      if (key === " ") {
        if (isControlElement(e.target)) return;
        e.preventDefault();
        if (!e.repeat) {
          handleInteract();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const clearHeldInputs = () => {
      keysRef.current.clear();
      setMobileDir(0, 0);
    };
    let contextLost = false;
    let loopRunning = false;
    const shouldSuspendLoop = () =>
      disposed ||
      contextLost ||
      pausedRef.current ||
      modalOpenRef.current ||
      (typeof document !== "undefined" && document.hidden);
    const onVisibilityChange = () => {
      if (document.hidden) {
        clearHeldInputs();
      } else {
        lastTime = performance.now();
        qualityMonitor.suppressFor(0.8);
      }
      syncLoopFnRef.current?.();
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      clearHeldInputs();
      syncLoopFnRef.current?.();
      onWebGLErrorRef.current?.("WebGL graphics context was interrupted on this device.");
    };
    const onContextRestored = () => {
      contextLost = false;
      renderer.shadowMap.needsUpdate = true;
      syncLoopFnRef.current?.();
    };
    // ====== CLICK-TO-INSPECT BUILDINGS & CLICK-TO-WALK (Raycaster) ======
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const groundHitPoint = new THREE.Vector3();
    let walkTarget: { x: number; z: number; stalledSec: number } | null = null;
    let hoveredBuildingId: BuildingId | null = null;
    let pointerDownPos: { x: number; y: number } | null = null;

    // Crisp golden destination ring shown when clicking the ground to walk
    const walkMarkerMat = new THREE.MeshBasicMaterial({
      color: 0xf4c855,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    });
    const walkMarker = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.52, 20), walkMarkerMat);
    walkMarker.rotation.x = -Math.PI / 2;
    walkMarker.visible = false;
    labelScene.add(walkMarker);

    const setPointerFromClient = (clientX: number, clientY: number): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return true;
    };

    const pickInteractiveTarget = (clientX: number, clientY: number) => {
      if (!setPointerFromClient(clientX, clientY)) return null;
      raycaster.setFromCamera(pointerNdc, camera);
      if (currentInteriorRef.current !== null) {
        const roomTargets = clickableInteriorMeshes.filter((obj) =>
          currentInteriorRef.current === "tavern"
            ? obj.parent === tavernLabelsGroup
            : obj.parent === wizardLabelsGroup
        );
        const hits = raycaster.intersectObjects(roomTargets, false);
        if (hits.length > 0) {
          return {
            kind: "interior" as const,
            action: hits[0].object.userData.clickInteriorAction as "tavern" | "wizard" | "exit",
          };
        }
        return null;
      }
      const hits = raycaster.intersectObjects(clickableBuildingMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.clickBuildingId) {
        return {
          kind: "building" as const,
          id: hits[0].object.userData.clickBuildingId as BuildingId,
        };
      }
      return null;
    };

    const onCanvasPointerMove = (e: PointerEvent) => {
      if (modalOpenRef.current || e.pointerType === "touch") return;
      const picked = pickInteractiveTarget(e.clientX, e.clientY);
      const nextHover = picked?.kind === "building" ? picked.id : null;
      if (nextHover !== hoveredBuildingId) {
        hoveredBuildingId = nextHover;
      }
      renderer.domElement.style.cursor = picked ? "pointer" : "default";
    };

    const onCanvasPointerDown = (e: PointerEvent) => {
      if (modalOpenRef.current || e.button !== 0) return;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onCanvasPointerUp = (e: PointerEvent) => {
      if (modalOpenRef.current || !pointerDownPos) return;
      const dragDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dragDist > 8) return;

      const picked = pickInteractiveTarget(e.clientX, e.clientY);
      if (picked?.kind === "building") {
        walkTarget = null;
        walkMarker.visible = false;
        onInteractRef.current(picked.id);
        return;
      }
      if (picked?.kind === "interior") {
        walkTarget = null;
        walkMarker.visible = false;
        if (picked.action === "exit") {
          exitRequestFnRef.current?.();
        } else {
          onInteractRef.current(picked.action);
        }
        return;
      }

      // Click empty ground to smoothly walk there
      if (setPointerFromClient(e.clientX, e.clientY)) {
        raycaster.setFromCamera(pointerNdc, camera);
        const targetPlaneY = currentInteriorRef.current ? 0 : getGroundElevation(playerPosRef.current.x, playerPosRef.current.z);
        groundPlane.constant = -targetPlaneY;
        if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
          const bounds =
            currentInteriorRef.current === "tavern"
              ? TAVERN_INTERIOR_BOUNDS
              : currentInteriorRef.current === "wizard"
              ? WIZARD_INTERIOR_BOUNDS
              : EXPANDED_WORLD_BOUNDS;
          const clampedX = Math.max(bounds.minX + 0.3, Math.min(bounds.maxX - 0.3, groundHitPoint.x));
          const clampedZ = Math.max(bounds.minZ + 0.3, Math.min(bounds.maxZ - 0.3, groundHitPoint.z));
          walkTarget = { x: clampedX, z: clampedZ, stalledSec: 0 };
          const markerElev = currentInteriorRef.current ? 0.08 : getGroundElevation(clampedX, clampedZ) + 0.08;
          walkMarker.position.set(clampedX, markerElev, clampedZ);
          walkMarker.visible = true;
        }
      }
    };

    renderer.domElement.addEventListener("pointermove", onCanvasPointerMove);
    renderer.domElement.addEventListener("pointerdown", onCanvasPointerDown);
    renderer.domElement.addEventListener("pointerup", onCanvasPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearHeldInputs);
    document.addEventListener("visibilitychange", onVisibilityChange);
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);
    cleanups.push(() => {
      renderer.domElement.removeEventListener("pointermove", onCanvasPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onCanvasPointerDown);
      renderer.domElement.removeEventListener("pointerup", onCanvasPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearHeldInputs);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
    });

    // ====== QUALITY TIER & RESIZE ======
    const qualityMonitor = new QualityMonitor();
    let activeQualityTier: QualityTier = lowGraphicsRef.current ? 4 : 0;
    let appliedResScale = 1.0;

    const applyQualityProfile = (tier: QualityTier) => {
      activeQualityTier = tier;
      const profile = QUALITY_PROFILES[tier];
      if (moon.shadow.mapSize.width !== profile.shadowMapSize) {
        moon.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
        if (moon.shadow.map) {
          moon.shadow.map.dispose();
          moon.shadow.map = null;
        }
        renderer.shadowMap.needsUpdate = true;
      }
      const inRoom = currentInteriorRef.current !== null;
      for (const { light } of torchLights) {
        light.visible = profile.dynamicLightsEnabled && !inRoom;
      }
      // Keep player rim light active across all tiers so the character always reads cleanly
      playerRimLight.visible = true;

      if (appliedResScale !== profile.resolutionScale) {
        appliedResScale = profile.resolutionScale;
        const rw = Math.max(160, Math.floor((window.innerWidth / PIXEL_SCALE) * appliedResScale));
        const rh = Math.max(120, Math.floor((window.innerHeight / PIXEL_SCALE) * appliedResScale));
        renderTarget.setSize(rw, rh);
      }
    };

    applyQualityProfile(activeQualityTier);
    syncQualityFnRef.current = (low: boolean) => {
      qualityMonitor.reset();
      applyQualityProfile(low ? 4 : 0);
    };
    suppressQualityFnRef.current = (seconds: number) => {
      qualityMonitor.suppressFor(seconds);
    };

    const renderCompositeFrame = () => {
      renderer.setRenderTarget(renderTarget);
      renderer.clear(true, true, true);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.clear(true, true, true);
      renderer.render(screenScene, screenCam);
      renderer.clearDepth();
      renderer.render(labelScene, camera);
    };

    const updateCameraFrustum = (w: number, h: number) => {
      const baseCamSize = currentInteriorRef.current !== null ? 6.2 : 12;
      const f = computeOrthoFrustum(w, h, baseCamSize);
      camera.left = f.left;
      camera.right = f.right;
      camera.top = f.top;
      camera.bottom = f.bottom;
      camera.updateProjectionMatrix();
    };

    const onResize = () => {
      qualityMonitor.suppressFor(0.8);
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      updateCameraFrustum(w, h);
      renderer.setSize(w, h);
      const scale = QUALITY_PROFILES[activeQualityTier].resolutionScale;
      renderTarget.setSize(
        Math.max(160, Math.floor((w / PIXEL_SCALE) * scale)),
        Math.max(120, Math.floor((h / PIXEL_SCALE) * scale))
      );
      if (!contextLost && !pausedRef.current && !loopRunning) {
        renderCompositeFrame();
      }
    };
    window.addEventListener("resize", onResize);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(container);
    }
    cleanups.push(() => {
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
    });

    // ====== ANIMATION (frame-rate independent with clamped delta) ======
    let lastTime = performance.now();
    let elapsed = 0;
    let walkCycle = 0;
    let lastPosEmitTime = 0;
    let lastTimeEmitTime = 0;
    let lastEmittedX = playerPosRef.current.x;
    let lastEmittedZ = playerPosRef.current.z;
    onPlayerPosChangeRef.current?.({ x: lastEmittedX, z: lastEmittedZ });

    const targetFogColor = new THREE.Color(ZONE_METADATA.town.fogColorHex);
    const cycleTintColor = new THREE.Color(0x161932);
    const lanternDayColor = new THREE.Color(0x555c6e);
    const lanternNightColor = new THREE.Color(0xffcc44);
    let lastCloakState = cloakEquippedRef.current;
    let familiarPosX = familiarGroup.position.x;
    let familiarPosZ = familiarGroup.position.z;

    const snapCameraAndFamiliar = () => {
      const px = playerPosRef.current.x;
      const pz = playerPosRef.current.z;
      const elev = currentInteriorRef.current ? 0 : getGroundElevation(px, pz);
      playerGroup.position.set(px, elev, pz);
      familiarPosX = px + 0.9;
      familiarPosZ = pz + 0.9;
      familiarGroup.position.set(familiarPosX, elev + 1.45, familiarPosZ);
      camLookTarget.set(px, 0, pz);
      camera.position.set(px + followOffset.x, followOffset.y, pz + followOffset.z);
      camera.lookAt(camLookTarget);
      sweepDone = true;
    };

    enterInteriorFnRef.current = (id: InteriorId) => {
      savedOutdoorPosRef.current = { x: playerPosRef.current.x, z: playerPosRef.current.z };
      currentInteriorRef.current = id;
      walkTarget = null;
      walkMarker.visible = false;
      outdoorWorldGroup.visible = false;
      tavernRoomGroup.visible = id === "tavern";
      wizardRoomGroup.visible = id === "wizard";
      outdoorLabelsGroup.visible = false;
      tavernLabelsGroup.visible = id === "tavern";
      wizardLabelsGroup.visible = id === "wizard";
      applyQualityProfile(activeQualityTier);
      updateCameraFrustum(
        Math.max(1, container.clientWidth || window.innerWidth),
        Math.max(1, container.clientHeight || window.innerHeight)
      );
      const roomCenterX = id === "tavern" ? 0 : 32;
      // Spawn comfortably on the center rug facing the dossier/tome (NOT on the exit threshold)
      playerPosRef.current.set(roomCenterX, 0, 72.5);
      playerGroup.rotation.y = Math.PI;
      nearBuildingRef.current = null;
      nearVillagerRef.current = null;
      nearSecretRef.current = null;
      onNearBuilding(null);
      onNearVillagerRef.current?.(null);
      onNearSecretRef.current?.(null);
      snapCameraAndFamiliar();
      lastEmittedX = roomCenterX;
      lastEmittedZ = 72.5;
      onPlayerPosChangeRef.current?.({ x: lastEmittedX, z: lastEmittedZ });
      onInteriorChangeRef.current?.(id);
    };

    exitRequestFnRef.current = () => {
      const prevId = currentInteriorRef.current;
      currentInteriorRef.current = null;
      walkTarget = null;
      walkMarker.visible = false;
      outdoorWorldGroup.visible = true;
      tavernRoomGroup.visible = false;
      wizardRoomGroup.visible = false;
      outdoorLabelsGroup.visible = true;
      tavernLabelsGroup.visible = false;
      wizardLabelsGroup.visible = false;
      applyQualityProfile(activeQualityTier);
      updateCameraFrustum(
        Math.max(1, container.clientWidth || window.innerWidth),
        Math.max(1, container.clientHeight || window.innerHeight)
      );
      nearInteriorActionRef.current = null;
      onNearInteriorActionRef.current?.(null);
      const preferredDoorPos =
        prevId === "tavern"
          ? { x: -8, z: 11.9 }
          : prevId === "wizard"
          ? { x: 0, z: -5.9 }
          : savedOutdoorPosRef.current;
      const npcExitColliders: ColliderBox[] = villagerRuntimes.map((vr) => ({
        minX: vr.x - 0.35,
        maxX: vr.x + 0.35,
        minZ: vr.z - 0.35,
        maxZ: vr.z + 0.35,
        label: vr.def.id,
      }));
      const safeExitPos = findSafePosition(
        preferredDoorPos,
        colliders.concat(npcExitColliders),
        EXPANDED_WORLD_BOUNDS
      );
      playerPosRef.current.set(safeExitPos.x, 0, safeExitPos.z);
      playerGroup.rotation.y = 0;
      snapCameraAndFamiliar();
      lastEmittedX = safeExitPos.x;
      lastEmittedZ = safeExitPos.z;
      onPlayerPosChangeRef.current?.({ x: lastEmittedX, z: lastEmittedZ });
      onInteriorChangeRef.current?.(null);
    };

    // Pre-allocated collider pool to eliminate per-frame heap allocations in hot loop
    const npcColliderPool: ColliderBox[] = villagerRuntimes.map((vr) => ({
      minX: vr.x - 0.35,
      maxX: vr.x + 0.35,
      minZ: vr.z - 0.35,
      maxZ: vr.z + 0.35,
      label: vr.def.id,
    }));
    const outdoorCombinedColliders: ColliderBox[] = [...colliders, ...npcColliderPool];

    const animate = (now: number) => {
      if (shouldSuspendLoop()) {
        loopRunning = false;
        return;
      }
      animFrameRef.current = requestAnimationFrame(animate);
      const rawFrameMs = now - lastTime;
      const dt = clampDeltaSec(rawFrameMs);
      lastTime = now;
      elapsed += dt;
      if (!lowGraphicsRef.current) {
        const nextTier = qualityMonitor.recordFrame(rawFrameMs);
        if (nextTier !== null) {
          applyQualityProfile(nextTier);
        }
      }
      const keys = keysRef.current;
      const insideRoom = currentInteriorRef.current;

      // ---- Sync Royal Cloak appearance if toggled ----
      if (cloakEquippedRef.current !== lastCloakState) {
        lastCloakState = cloakEquippedRef.current;
        if (lastCloakState) {
          cloakHoodMat.color.setHex(0x1e6b52);
          capeMat.color.setHex(0x1a5e48);
          scarfMat.color.setHex(0xf5c842);
          playerAuraMat.color.setHex(0x55ee99);
          playerAuraMat.opacity = 0.55;
          familiarBodyMat.color.setHex(0x287654);
          familiarWingMat.color.setHex(0xf2c94c);
        } else {
          cloakHoodMat.color.setHex(0x283044);
          capeMat.color.setHex(0x2b354d);
          scarfMat.color.setHex(0xd9483b);
          playerAuraMat.color.setHex(0xf0c248);
          playerAuraMat.opacity = 0.42;
          familiarBodyMat.color.setHex(0x6b58a6);
          familiarWingMat.color.setHex(0x8b76c8);
        }
      }

      // ---- Update patrolling villagers ----
      for (let vi = 0; vi < villagerRuntimes.length; vi++) {
        const vr = villagerRuntimes[vi];
        if (!insideRoom && vr.def.patrolTo && !reducedMotionActive) {
          const dest = vr.targetIdx === 1 ? vr.def.patrolTo : { x: vr.def.x, z: vr.def.z };
          const toX = dest.x - vr.x;
          const toZ = dest.z - vr.z;
          const distToDest = Math.hypot(toX, toZ);
          const distToPlayer = Math.hypot(
            playerPosRef.current.x - vr.x,
            playerPosRef.current.z - vr.z
          );
          if (vr.pauseTimer > 0) {
            vr.pauseTimer -= dt;
            vr.legL.rotation.x *= Math.exp(-10 * dt);
            vr.legR.rotation.x *= Math.exp(-10 * dt);
          } else if (distToPlayer < 1.35) {
            // Pause and face player politely when nearby
            vr.group.rotation.y = Math.atan2(
              playerPosRef.current.x - vr.x,
              playerPosRef.current.z - vr.z
            );
            vr.legL.rotation.x *= Math.exp(-10 * dt);
            vr.legR.rotation.x *= Math.exp(-10 * dt);
          } else if (distToDest < 0.12) {
            vr.targetIdx = vr.targetIdx === 1 ? 0 : 1;
            vr.pauseTimer = 1.4;
          } else {
            const spd = (vr.def.speed || 1.2) * dt;
            const nx = (toX / distToDest) * spd;
            const nz = (toZ / distToDest) * spd;
            vr.x += nx;
            vr.z += nz;
            vr.group.rotation.y = Math.atan2(nx, nz);
            vr.walkPhase += dt * 7.5;
            vr.legL.rotation.x = Math.sin(vr.walkPhase) * 0.4;
            vr.legR.rotation.x = -Math.sin(vr.walkPhase) * 0.4;
          }
        }
        const vy = getGroundElevation(vr.x, vr.z);
        vr.group.position.set(vr.x, vy, vr.z);
        const box = npcColliderPool[vi];
        box.minX = vr.x - 0.35;
        box.maxX = vr.x + 0.35;
        box.minZ = vr.z - 0.35;
        box.maxZ = vr.z + 0.35;
      }

      // ---- Player movement ----
      if (!modalOpenRef.current) {
        let dx = 0;
        let dz = 0;
        // Isometric movement: map WASD to isometric axes
        if (keys.has("w") || keys.has("arrowup")) { dx -= 1; dz -= 1; }
        if (keys.has("s") || keys.has("arrowdown")) { dx += 1; dz += 1; }
        if (keys.has("a") || keys.has("arrowleft")) { dx -= 1; dz += 1; }
        if (keys.has("d") || keys.has("arrowright")) { dx += 1; dz -= 1; }

        // Mobile d-pad / thumbstick input (reads directly from shared module)
        if (mobileInput.dx !== 0 || mobileInput.dz !== 0) {
          dx += mobileInput.dx + mobileInput.dz;
          dz += mobileInput.dz - mobileInput.dx;
        }

        // Manual input immediately cancels click-to-walk target
        if (dx !== 0 || dz !== 0) {
          walkTarget = null;
          walkMarker.visible = false;
        } else if (walkTarget) {
          const toX = walkTarget.x - playerPosRef.current.x;
          const toZ = walkTarget.z - playerPosRef.current.z;
          const dist = Math.hypot(toX, toZ);
          if (dist < 0.35) {
            walkTarget = null;
            walkMarker.visible = false;
          } else {
            dx = toX;
            dz = toZ;
          }
        }

        // Mobile interact button
        if (consumeMobileInteract()) {
          handleInteract();
        }

        const activeColliders =
          insideRoom === "tavern"
            ? tavernInteriorColliders
            : insideRoom === "wizard"
            ? wizardInteriorColliders
            : outdoorCombinedColliders;
        const activeBounds =
          insideRoom === "tavern"
            ? TAVERN_INTERIOR_BOUNDS
            : insideRoom === "wizard"
            ? WIZARD_INTERIOR_BOUNDS
            : EXPANDED_WORLD_BOUNDS;

        const prevX = playerPosRef.current.x;
        const prevZ = playerPosRef.current.z;
        const step = resolvePlayerStep(
          { x: prevX, z: prevZ },
          dx,
          dz,
          dt,
          activeColliders,
          undefined,
          undefined,
          activeBounds
        );

        // Auto-cancel click-to-walk cleanly if obstructed against a wall/prop
        if (walkTarget) {
          const actualMove = Math.hypot(step.x - prevX, step.z - prevZ);
          if (actualMove < 0.01) {
            walkTarget.stalledSec += dt;
            if (walkTarget.stalledSec > 0.25) {
              walkTarget = null;
              walkMarker.visible = false;
            }
          } else {
            walkTarget.stalledSec = 0;
          }
        }

        if (step.moved) {
          sweepDone = true;
          playerPosRef.current.x = step.x;
          playerPosRef.current.z = step.z;

          // Face direction
          playerGroup.rotation.y = Math.atan2(step.moveDx, step.moveDz);

          // Walk animation — full body (frame-rate independent)
          walkCycle += WALK_CYCLE_RAD_PER_SEC * dt;
          const swing = Math.sin(walkCycle);
          const swingAlt = Math.sin(walkCycle + Math.PI);

          // Legs swing forward/back
          legL.rotation.x = swing * 0.5;
          legL.position.y = 0.25 + Math.abs(swing) * 0.05;
          legL.position.z = swing * 0.12;
          legR.rotation.x = swingAlt * 0.5;
          legR.position.y = 0.25 + Math.abs(swingAlt) * 0.05;
          legR.position.z = swingAlt * 0.12;

          // Arms/daggers swing opposite to legs
          rBlade.rotation.x = swingAlt * 0.4;
          rBlade.position.z = 0.1 + swingAlt * 0.1;
          rHandle.rotation.x = swingAlt * 0.4;
          rHandle.position.z = 0.1 + swingAlt * 0.1;
          lBlade.rotation.x = swing * 0.4;
          lBlade.position.z = 0.1 + swing * 0.1;
          lHandle.rotation.x = swing * 0.4;
          lHandle.position.z = 0.1 + swing * 0.1;

          // Body bob
          const bobOffset = Math.abs(Math.sin(walkCycle * 2)) * 0.04;
          playerBody.position.y = 0.8 + bobOffset;
          scarf.position.y = 1.17 + bobOffset;
          playerHead.position.y = 1.45 + bobOffset;
          hoodTop.position.y = 1.8 + bobOffset;

          // Cape flutter
          cape.rotation.x = swing * 0.15;
          cape.position.z = -0.25 - Math.abs(swing) * 0.05;
        } else {
          // Idle — smoothly return to default (frame-rate independent exponential decay)
          const idleDecay = Math.exp(-13.4 * dt);
          const capeDecay = Math.exp(-9.75 * dt);
          legL.rotation.x *= idleDecay;
          legR.rotation.x *= idleDecay;
          legL.position.y = 0.25;
          legR.position.y = 0.25;
          legL.position.z *= idleDecay;
          legR.position.z *= idleDecay;
          rBlade.rotation.x *= idleDecay;
          rHandle.rotation.x *= idleDecay;
          lBlade.rotation.x *= idleDecay;
          lHandle.rotation.x *= idleDecay;
          playerBody.position.y = 0.8;
          scarf.position.y = 1.17;
          playerHead.position.y = 1.45;
          hoodTop.position.y = 1.8;
          cape.rotation.x *= capeDecay;
          cape.position.z = -0.26;
        }

        const playerElev = insideRoom ? 0 : getGroundElevation(playerPosRef.current.x, playerPosRef.current.z);
        playerGroup.position.set(
          playerPosRef.current.x,
          playerElev,
          playerPosRef.current.z
        );

        // Zone check (only outdoors so entering rooms preserves outskirt map context cleanly)
        if (!insideRoom) {
          const detectedZone = detectPlayerZone(playerPosRef.current.x, playerPosRef.current.z);
          if (detectedZone !== currentZoneRef.current) {
            currentZoneRef.current = detectedZone;
            onZoneChangeRef.current?.(detectedZone);
          }
        }

        if (
          now - lastPosEmitTime > 110 &&
          (Math.abs(playerPosRef.current.x - lastEmittedX) > 0.15 ||
            Math.abs(playerPosRef.current.z - lastEmittedZ) > 0.15)
        ) {
          lastPosEmitTime = now;
          lastEmittedX = playerPosRef.current.x;
          lastEmittedZ = playerPosRef.current.z;
          onPlayerPosChangeRef.current?.({ x: lastEmittedX, z: lastEmittedZ });
        }
      } else {
        sweepDone = true;
      }

      // ---- Day/Night cycle & optional gentle weather ----
      const qualityProfile = QUALITY_PROFILES[activeQualityTier];
      const dayNight = computeDayNightState(elapsed / DAY_CYCLE_DURATION_SEC, nightPinnedRef.current);
      const isRaining =
        qualityProfile.rainEnabled && !insideRoom && !reducedMotionActive && (elapsed % 60) > 36;
      ambient.intensity = insideRoom ? 1.35 : dayNight.ambientIntensity;
      moon.intensity = insideRoom ? 1.65 : dayNight.dirIntensity;
      moon.color.setHex(insideRoom ? 0xffe4b8 : dayNight.dirColorHex);
      moon.position.y = insideRoom ? 28 : dayNight.sunHeight;
      lanternGlassMat.color.copy(lanternDayColor).lerp(lanternNightColor, dayNight.lanternFactor);

      if (insideRoom) {
        targetFogColor.setHex(insideRoom === "tavern" ? 0x19121a : 0x141226);
      } else {
        const zoneHex = ZONE_METADATA[currentZoneRef.current].fogColorHex;
        targetFogColor.setHex(zoneHex);
        cycleTintColor.setHex(dayNight.skyTintHex);
        targetFogColor.lerp(cycleTintColor, 0.55);
      }

      if (now - lastTimeEmitTime > 950) {
        lastTimeEmitTime = now;
        onTimeInfoChangeRef.current?.({
          label: dayNight.label,
          emoji: dayNight.emoji,
          raining: isRaining,
        });
      }

      // Smoothly transition fog & background on zone/time transitions
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.lerp(targetFogColor, expDampingAlpha(3.2, dt));
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetFogColor, expDampingAlpha(3.2, dt));
      }

      // Update gentle rain overlay around player
      rainPoints.visible = isRaining;
      if (isRaining) {
        const rp = rainGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < rainCount; i++) {
          rp[i * 3 + 1] -= 14 * dt;
          if (rp[i * 3 + 1] < 0) {
            rp[i * 3] = playerPosRef.current.x + (Math.random() - 0.5) * 32;
            rp[i * 3 + 1] = 13 + Math.random() * 4;
            rp[i * 3 + 2] = playerPosRef.current.z + (Math.random() - 0.5) * 32;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      }

      // ---- Companion Familiar trailing & flapping ----
      const yaw = playerGroup.rotation.y;
      const famTargetX = playerPosRef.current.x - Math.sin(yaw) * 1.05 + Math.cos(yaw) * 0.65;
      const famTargetZ = playerPosRef.current.z - Math.cos(yaw) * 1.05 - Math.sin(yaw) * 0.65;
      const famAlpha = expDampingAlpha(4.8, dt);
      familiarPosX += (famTargetX - familiarPosX) * famAlpha;
      familiarPosZ += (famTargetZ - familiarPosZ) * famAlpha;
      const famElev = insideRoom ? 0 : getGroundElevation(familiarPosX, familiarPosZ);
      familiarGroup.position.set(
        familiarPosX,
        famElev + 1.48 + (reducedMotionActive ? 0 : Math.sin(elapsed * 3.4) * 0.12),
        familiarPosZ
      );
      familiarGroup.rotation.y = yaw;
      const flap = reducedMotionActive ? 0 : Math.sin(elapsed * 9) * 0.42;
      famWingL.rotation.z = flap;
      famWingR.rotation.z = -flap;

      // ---- Secret collectibles animation ----
      for (const item of secretItems) {
        const collected = foundSecretsRef.current.has(item.def.id);
        if (item.def.id === "stray-cat") {
          item.accent.rotation.x = reducedMotionActive
            ? -0.5
            : -0.5 + Math.sin(elapsed * (collected ? 5 : 2.5)) * 0.25;
          item.ringMat.opacity = collected
            ? 0.12
            : reducedMotionActive
            ? 0.35
            : 0.35 + Math.sin(elapsed * 3) * 0.15;
          item.ringMat.color.setHex(collected ? 0x55dd88 : 0xffdc66);
        } else {
          item.group.visible = !collected;
          if (!collected && !reducedMotionActive) {
            item.accent.rotation.y = elapsed * 1.8;
            item.accent.position.y = 0.22 + Math.sin(elapsed * 2.6) * 0.08;
            item.ringMat.opacity = 0.3 + Math.sin(elapsed * 3) * 0.18;
          }
        }
      }

      if (!reducedMotionActive) {
        // ---- Interior orb / flame flicker ----
        interiorScryOrb.rotation.y = elapsed * 1.4;
        interiorScryOrb.position.y = 1.65 + Math.sin(elapsed * 2.4) * 0.12;
        hearthEmbers.scale.setScalar(0.9 + Math.sin(elapsed * 6) * 0.12);

        // Gently bob lakeside rowboat & hilltop campfire flame
        lakeBoatGroup.position.y = 0.18 + Math.sin(elapsed * 1.8) * 0.04;
        lakeBoatGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.04;
        hillFlame.scale.setScalar(0.85 + Math.sin(elapsed * 7) * 0.2);
        hillFlame.rotation.y = elapsed * 2.5;
      }

      // ---- Opening camera sweep or smooth player follow ----
      if (!sweepDone) {
        sweepElapsed += dt;
        const rawT = Math.min(sweepElapsed / SWEEP_DURATION, 1);
        const eased = 1 - Math.pow(1 - rawT, 3);
        camLookTarget.lerpVectors(sweepStartTarget, playerPosRef.current, eased);
        camLookTarget.y = 0;
        const offX = THREE.MathUtils.lerp(sweepStartOffset.x, followOffset.x, eased);
        const offY = THREE.MathUtils.lerp(sweepStartOffset.y, followOffset.y, eased);
        const offZ = THREE.MathUtils.lerp(sweepStartOffset.z, followOffset.z, eased);
        camera.position.set(camLookTarget.x + offX, offY, camLookTarget.z + offZ);
        camera.lookAt(camLookTarget);
        if (rawT >= 1) sweepDone = true;
      } else {
        const camTargetX = playerPosRef.current.x + followOffset.x;
        const camTargetZ = playerPosRef.current.z + followOffset.z;
        const camAlpha = expDampingAlpha(CAMERA_SMOOTH_RATE, dt);
        camera.position.x += (camTargetX - camera.position.x) * camAlpha;
        camera.position.z += (camTargetZ - camera.position.z) * camAlpha;
        camera.position.y = followOffset.y;
        camLookTarget.set(playerPosRef.current.x, 0, playerPosRef.current.z);
        camera.lookAt(camLookTarget);
      }

      // ---- Proximity check (interiors OR secrets -> villagers -> buildings) ----
      if (insideRoom) {
        let nextAction: InteriorActionPrompt | null = null;
        if (playerPosRef.current.z >= 74.15) {
          nextAction = {
            id: "exit-interior",
            label: "Exit to Town Square",
            emoji: "🚪",
            actionType: "exit",
          };
        } else if (insideRoom === "tavern") {
          nextAction = {
            id: "tavern-dossier",
            label: "Adventurer's Dossier — Bio & Experience",
            emoji: "📖",
            actionType: "modal",
            buildingId: "tavern",
          };
        } else {
          nextAction = {
            id: "wizard-tome",
            label: "Arcane Character Tome — Skills & Sheet",
            emoji: "🔮",
            actionType: "modal",
            buildingId: "wizard",
          };
        }
        if (nextAction.id !== nearInteriorActionRef.current?.id) {
          nearInteriorActionRef.current = nextAction;
          onNearInteriorActionRef.current?.(nextAction);
        }
      } else {
        if (nearInteriorActionRef.current !== null) {
          nearInteriorActionRef.current = null;
          onNearInteriorActionRef.current?.(null);
        }

        let closestSecret: SecretFindDef | null = null;
        let closestSecDist = SECRET_INTERACT_DISTANCE;
        for (const item of secretItems) {
          if (foundSecretsRef.current.has(item.def.id)) continue;
          const d = Math.hypot(
            playerPosRef.current.x - item.def.x,
            playerPosRef.current.z - item.def.z
          );
          if (d < closestSecDist) {
            closestSecDist = d;
            closestSecret = item.def;
          }
        }
        if (closestSecret?.id !== nearSecretRef.current?.id) {
          nearSecretRef.current = closestSecret;
          onNearSecretRef.current?.(closestSecret);
        }

        let closestVillager: VillagerDef | null = null;
        let closestNpcDist = VILLAGER_INTERACT_DISTANCE;
        for (const vr of villagerRuntimes) {
          const d = Math.hypot(playerPosRef.current.x - vr.x, playerPosRef.current.z - vr.z);
          if (d < closestNpcDist) {
            closestNpcDist = d;
            closestVillager = vr.def;
          }
        }

        if (closestVillager?.id !== nearVillagerRef.current?.id) {
          nearVillagerRef.current = closestVillager;
          onNearVillagerRef.current?.(closestVillager);
        }

        let closestBuilding: BuildingDef | null = null;
        let closestDist = INTERACT_DISTANCE;

        for (const b of BUILDINGS) {
          const distX = playerPosRef.current.x - b.x;
          const distZ = playerPosRef.current.z - b.z;
          const dist = Math.sqrt(distX * distX + distZ * distZ);
          if (dist < closestDist) {
            closestDist = dist;
            closestBuilding = b;
          }
        }

        if (closestBuilding !== nearBuildingRef.current) {
          nearBuildingRef.current = closestBuilding;
          if (closestBuilding) {
            onNearBuilding({ id: closestBuilding.id, name: closestBuilding.name, emoji: closestBuilding.emoji });
          } else {
            onNearBuilding(null);
          }
        }
      }

      // ---- Torch flicker (street lanterns scale smoothly with dusk/night) ----
      if (qualityProfile.dynamicLightsEnabled && !insideRoom) {
        torchLights.forEach(({ light, baseIntensity }, i) => {
          const isLantern = baseIntensity <= 1.6;
          const factor = isLantern ? 0.2 + 0.8 * dayNight.lanternFactor : 1;
          light.intensity = reducedMotionActive
            ? baseIntensity * factor
            : (baseIntensity +
                Math.sin(elapsed * 8 + i * 2) * 0.4 +
                Math.sin(elapsed * 13 + i * 5) * 0.2 +
                Math.random() * 0.1) *
              factor;
        });
      }

      if (!reducedMotionActive) {
        // ---- Fireflies ----
        const pp = particleGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < particleCount; i++) {
          pp[i * 3 + 1] += Math.sin(elapsed * pSpeeds[i] + i) * 0.18 * dt;
          pp[i * 3] += Math.sin(elapsed * 0.2 + i * 0.5) * 0.12 * dt;
        }
        particleGeo.attributes.position.needsUpdate = true;

        // ---- Beacon bobbing ----
        beacons.forEach(({ mesh, glow, baseY }, i) => {
          const bob = Math.sin(elapsed * 1.5 + i * 0.8) * 0.3;
          mesh.position.y = baseY + bob;
          mesh.rotation.y = elapsed * 0.8 + i;
          glow.position.y = baseY + bob;
          (glow.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(elapsed * 2 + i) * 0.08;
        });

        // ---- Campfire animation ----
        fireCubes.forEach((cube, i) => {
          cube.position.y = 0.2 + Math.abs(Math.sin(elapsed * 4 + i * 1.5)) * 0.4;
          cube.rotation.y = elapsed * 2 + i;
          cube.rotation.x = elapsed * 1.5 + i * 0.5;
          const s = 0.8 + Math.sin(elapsed * 6 + i) * 0.2;
          cube.scale.set(s, s, s);
        });

        // ---- Wizard crystals orbit ----
        crystals.forEach((crystal, i) => {
          const angle = elapsed * 0.5 + (i / 4) * Math.PI * 2;
          crystal.position.x = Math.cos(angle) * 2.5;
          crystal.position.z = -10 + Math.sin(angle) * 2.5;
          crystal.position.y = 4 + Math.sin(elapsed * 2 + i) * 0.5;
          crystal.rotation.y = elapsed * 2;
          crystal.rotation.x = elapsed * 1.5;
        });

        // ---- Magic circle pulse ----
        (magicCircleMat as THREE.MeshBasicMaterial).opacity = 0.15 + Math.sin(elapsed * 1.5) * 0.1;

        // ---- Chimney smoke ----
        const sp = smokeGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < smokeCount; i++) {
          sp[i * 3 + 1] += smokeSpeeds[i] * dt; // rise
          sp[i * 3] += Math.sin(elapsed + i) * 0.12 * dt; // drift
          // Reset when too high
          if (sp[i * 3 + 1] > 10) {
            const cp = chimneyPositions[i % chimneyPositions.length];
            sp[i * 3] = cp.x + (Math.random() - 0.5) * 0.3;
            sp[i * 3 + 1] = 5;
            sp[i * 3 + 2] = cp.z + (Math.random() - 0.5) * 0.3;
          }
        }
        smokeGeo.attributes.position.needsUpdate = true;

        // ---- Fountain water drops ----
        const dp = dropGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < dropCount; i++) {
          dp[i * 3 + 1] -= dropSpeeds[i] * dt; // fall
          const a = (i / dropCount) * Math.PI * 2;
          const radius = 0.3 + (2.0 - dp[i * 3 + 1]) * 0.3; // spread as they fall
          dp[i * 3] = -3.5 + Math.cos(a + elapsed * 0.5) * radius;
          dp[i * 3 + 2] = -3.5 + Math.sin(a + elapsed * 0.5) * radius;
          // Reset when reaching basin
          if (dp[i * 3 + 1] < 0.3) {
            dp[i * 3 + 1] = 1.9 + Math.random() * 0.2;
          }
        }
        dropGeo.attributes.position.needsUpdate = true;

        // ---- Star twinkle & 3D sculpture spin ----
        starMat.opacity = 0.4 + Math.sin(elapsed * 0.4) * 0.15;
        wireSculpture.rotation.y = elapsed * 0.9;
        wireSculpture.rotation.x = 0.55 + Math.sin(elapsed * 0.7) * 0.2;
      }

      // Hover highlight on floating full-res building labels & gentle walk marker pulse
      for (const [bid, lbl] of buildingLabelMap) {
        const active = hoveredBuildingId === bid || nearBuildingRef.current?.id === bid;
        const targetMult = active ? 1.12 : 1.0;
        lbl.sprite.scale.x += (lbl.baseScaleX * targetMult - lbl.sprite.scale.x) * expDampingAlpha(14, dt);
        lbl.sprite.scale.y += (lbl.baseScaleY * targetMult - lbl.sprite.scale.y) * expDampingAlpha(14, dt);
        lbl.material.opacity = active ? 1.0 : 0.92;
      }
      if (walkMarker.visible && !reducedMotionActive) {
        const pulse = 1 + Math.sin(elapsed * 6) * 0.12;
        walkMarker.scale.set(pulse, pulse, 1);
      }

      // ---- Render pixelated world + razor-sharp native label overlay ----
      renderCompositeFrame();
      if (import.meta.env.DEV) {
        const winDebug = window as unknown as {
          __TOWN_RENDERER_INFO__?: { calls: number; triangles: number };
          __TOWN_QUALITY__?: { tier: QualityTier; lowGraphics: boolean; renderWidth: number; renderHeight: number; shadowSize: number };
        };
        winDebug.__TOWN_RENDERER_INFO__ = {
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        };
        winDebug.__TOWN_QUALITY__ = {
          tier: activeQualityTier,
          lowGraphics: lowGraphicsRef.current,
          renderWidth: renderTarget.width,
          renderHeight: renderTarget.height,
          shadowSize: moon.shadow.mapSize.width,
        };
      }
    };

      syncLoopFnRef.current = () => {
        if (shouldSuspendLoop()) {
          if (loopRunning) {
            cancelAnimationFrame(animFrameRef.current);
            loopRunning = false;
          }
          return;
        }
        if (!loopRunning) {
          loopRunning = true;
          lastTime = performance.now();
          qualityMonitor.suppressFor(0.8);
          animFrameRef.current = requestAnimationFrame(animate);
        }
      };
      cleanups.push(() => {
        syncLoopFnRef.current = null;
        loopRunning = false;
      });

      // Asynchronous shader pre-compilation before first frame & splash fade
      if (typeof renderer.compileAsync === "function") {
        try {
          await renderer.compileAsync(scene, camera);
        } catch {
          renderer.compile(scene, camera);
        }
      }
      if (disposed) return;
      setSplashProgress(0.98);
      await yieldTask();
      if (disposed) return;

      renderCompositeFrame();
      setSplashProgress(1);
      onFirstFrameRef.current?.();

      syncLoopFnRef.current?.();
    };

    void initRealm().catch((err: unknown) => {
      const reason =
        err instanceof Error && err.message
          ? err.message
          : "WebGL graphics are unavailable on this browser.";
      onWebGLErrorRef.current?.(reason);
      onFirstFrameRef.current?.();
    });

    // ====== CLEANUP (dispose geometries, materials, render target & listeners) ======
    return () => {
      disposed = true;
      cancelAnimationFrame(animFrameRef.current);
      for (let i = cleanups.length - 1; i >= 0; i--) {
        cleanups[i]();
      }
    };
  }, [handleInteract, onNearBuilding]);

  return (
    <div
      ref={mountRef}
      id="town-world"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100dvh",
        zIndex: 0,
        touchAction: "none",
      }}
    />
  );
};

export default TownWorld;
