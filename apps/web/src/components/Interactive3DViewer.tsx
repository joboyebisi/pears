'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Play, Pause, Layers, Box as BoxIcon, Compass } from 'lucide-react';
import type { Interactive3DScenePayload } from '@pears/shared';
import { useAccessibility } from '@/lib/accessibility/theme-context';

interface Interactive3DViewerProps {
  payload: Interactive3DScenePayload;
}

function buildGeometry(shape: Interactive3DScenePayload['objects'][number]['shape']): THREE.BufferGeometry {
  switch (shape) {
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.45, 0.45, 1.4, 28);
    case 'cone':
      return new THREE.ConeGeometry(0.55, 1.3, 28);
    case 'torus':
      return new THREE.TorusGeometry(0.75, 0.14, 20, 48);
    case 'plane':
      return new THREE.BoxGeometry(2.4, 0.08, 2.4);
    case 'ring':
      return new THREE.TorusGeometry(0.9, 0.06, 16, 48);
    case 'octahedron':
      return new THREE.OctahedronGeometry(0.75, 0);
    case 'sphere':
    default:
      return new THREE.SphereGeometry(0.6, 32, 24);
  }
}

/**
 * Interactive 3D STEM Explorer
 * Powered by Three.js WebGL2 + OrbitControls from a strictly bounded Scene IR
 * (google/three-live safety invariants + moh4696/open-3d-skills exploded view & camera steps).
 */
export function Interactive3DViewer({ payload }: Interactive3DViewerProps) {
  const { prefs, locale } = useAccessibility();
  const isJa = locale === 'ja';

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedId, setSelectedId] = useState<string>(payload.objects[0]?.id || '');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [autoRotate, setAutoRotate] = useState<boolean>(!prefs.reducedMotion);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [webglError, setWebglError] = useState<string>('');

  const explodeRef = useRef(explodeFactor);
  const autoRotateRef = useRef(autoRotate);
  const selectedIdRef = useRef(selectedId);
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    explodeRef.current = explodeFactor;
  }, [explodeFactor]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const jumpToStep = (idx: number) => {
    const step = payload.steps?.[idx];
    if (!step) return;
    setActiveStepIdx(idx);
    if (step.focusObjectId) setSelectedId(step.focusObjectId);
    targetCamPosRef.current = new THREE.Vector3(...step.cameraPosition);
    targetLookAtRef.current = new THREE.Vector3(...step.target);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError('WebGL is unavailable on this device.');
      return;
    }

    const width = container.clientWidth || 640;
    const height = 400;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isDark = prefs.theme === 'calm_dark';
    const isPaper = prefs.theme === 'warm_paper';
    scene.background = new THREE.Color(isDark ? '#1e2128' : isPaper ? '#f7f1e5' : '#f8fafc');

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    const initialCam = payload.steps?.[0]?.cameraPosition || [0, 3.8, 7.2];
    const initialTarget = payload.steps?.[0]?.target || [0, 0.4, 0];
    camera.position.set(initialCam[0], initialCam[1], initialCam[2]);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.2;
    controls.maxDistance = 18;
    controls.target.set(initialTarget[0], initialTarget[1], initialTarget[2]);
    controls.update();

    // Calm 3-Point Scientific Studio Lighting
    scene.add(new THREE.AmbientLight(0xffffff, isDark ? 0.75 : 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45);
    fillLight.position.set(-6, 4, -5);
    scene.add(fillLight);

    if (payload.showGrid) {
      const grid = new THREE.GridHelper(
        10,
        12,
        isDark ? 0x3f4654 : 0xcbd5e1,
        isDark ? 0x2a2f3a : 0xe2e8f0
      );
      grid.position.y = -1.6;
      scene.add(grid);
    }

    if (payload.showAxes) {
      const axes = new THREE.AxesHelper(3.4);
      scene.add(axes);
    }

    // Build bounded Three.js meshes
    const meshEntries: Array<{
      id: string;
      mesh: THREE.Mesh;
      basePos: THREE.Vector3;
      explodeVec: THREE.Vector3;
      material: THREE.MeshStandardMaterial;
    }> = [];
    const entryById = new Map<string, (typeof meshEntries)[number]>();

    for (const obj of payload.objects) {
      const geo = buildGeometry(obj.shape);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.color || '#2563eb'),
        metalness: obj.metalness ?? 0.15,
        roughness: obj.roughness ?? 0.42,
        transparent: (obj.opacity ?? 1) < 0.99,
        opacity: obj.opacity ?? 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const basePos = new THREE.Vector3(...obj.position);
      mesh.position.copy(basePos);
      mesh.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
      mesh.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
      mesh.userData = { objectId: obj.id };
      scene.add(mesh);

      const fallbackDir =
        basePos.lengthSq() > 0.01
          ? basePos.clone().normalize().multiplyScalar(1.3)
          : new THREE.Vector3(0, 1.1, 0);
      const explodeVec = obj.explodeVector
        ? new THREE.Vector3(...obj.explodeVector)
        : fallbackDir;

      const entry = { id: obj.id, mesh, basePos, explodeVec, material: mat };
      meshEntries.push(entry);
      entryById.set(obj.id, entry);
    }

    // Build dynamic 3D connector cylinders (update with Exploded View!)
    const connEntries: Array<{
      from: (typeof meshEntries)[number];
      to: (typeof meshEntries)[number];
      mesh: THREE.Mesh;
    }> = [];
    const upVec = new THREE.Vector3(0, 1, 0);

    for (const conn of payload.connections || []) {
      const from = entryById.get(conn.fromId);
      const to = entryById.get(conn.toId);
      if (!from || !to) continue;
      const geo = new THREE.CylinderGeometry(conn.thickness, conn.thickness, 1, 12);
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(conn.color || '#64748b'),
        roughness: 0.5,
      });
      const cyl = new THREE.Mesh(geo, mat);
      scene.add(cyl);
      connEntries.push({ from, to, mesh: cyl });
    }

    // Raycaster for click-to-inspect 3D objects
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        meshEntries.map((e) => e.mesh),
        false
      );
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.objectId as string | undefined;
        if (hitId) setSelectedId(hitId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);

      controls.autoRotate = autoRotateRef.current && !prefs.reducedMotion;
      controls.autoRotateSpeed = 1.0;

      // Smoothly lerp camera when user taps a guided viewpoint step
      if (targetCamPosRef.current && targetLookAtRef.current) {
        const speed = prefs.reducedMotion ? 1 : 0.1;
        camera.position.lerp(targetCamPosRef.current, speed);
        controls.target.lerp(targetLookAtRef.current, speed);
        if (camera.position.distanceTo(targetCamPosRef.current) < 0.04) {
          targetCamPosRef.current = null;
          targetLookAtRef.current = null;
        }
      }

      // Apply Exploded View offset & highlight selected object
      const ef = explodeRef.current;
      const selId = selectedIdRef.current;
      for (const item of meshEntries) {
        item.mesh.position.copy(item.basePos).addScaledVector(item.explodeVec, ef);
        item.material.emissive.setHex(item.id === selId ? 0x222222 : 0x000000);
      }

      // Keep 3D connectors aligned between exploded objects
      for (const c of connEntries) {
        const p1 = c.from.mesh.position;
        const p2 = c.to.mesh.position;
        const dir = new THREE.Vector3().subVectors(p2, p1);
        const len = dir.length();
        c.mesh.position.copy(p1).addScaledVector(dir, 0.5);
        c.mesh.scale.set(1, Math.max(0.01, len), 1);
        if (len > 0.001) {
          c.mesh.quaternion.setFromUnitVectors(upVec, dir.normalize());
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      meshEntries.forEach((m) => {
        m.mesh.geometry.dispose();
        m.material.dispose();
      });
      connEntries.forEach((c) => {
        c.mesh.geometry.dispose();
        (c.mesh.material as THREE.Material).dispose();
      });
      renderer.dispose();
    };
  }, [payload, prefs.theme, prefs.reducedMotion]);

  const selectedObj =
    payload.objects.find((o) => o.id === selectedId) || payload.objects[0] || null;

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold pears-text">{payload.title}</p>
          <p className="text-xs pears-text-muted">
            {payload.subtitle ||
              (isJa
                ? 'ドラッグで回転・スクロールで拡大縮小・パーツをクリックして確認'
                : 'Drag to orbit · Scroll/pinch to zoom · Click any 3D part to inspect')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1.5 text-xs font-medium pears-text hover:border-gray-900"
          >
            {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoRotate ? (isJa ? '回転停止' : 'Pause') : isJa ? '自動回転' : 'Rotate'}
          </button>
          <button
            type="button"
            onClick={() => {
              setExplodeFactor(0);
              jumpToStep(0);
            }}
            className="inline-flex items-center gap-1 rounded-lg border pears-border pears-card px-2.5 py-1.5 text-xs font-medium pears-text hover:border-gray-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isJa ? 'リセット' : 'Reset'}
          </button>
        </div>
      </div>

      {/* Live WebGL 3D Canvas */}
      {webglError ? (
        <div className="rounded-2xl border pears-border pears-surface p-6 text-xs pears-text-muted">
          {webglError} — {payload.plainLanguageAlt}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl border pears-border">
          <div
            ref={mountRef}
            role="img"
            aria-label={payload.plainLanguageAlt}
            className="h-[400px] w-full cursor-grab active:cursor-grabbing"
          />
          <div className="pointer-events-none absolute left-3 top-3 rounded-full border pears-border bg-white/85 px-2.5 py-1 text-[10px] font-semibold text-gray-800 backdrop-blur-xs">
            3D WebGL · {payload.domain.toUpperCase()}
          </div>
        </div>
      )}

      {/* Open-3D-Skills Exploded View Slider */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border pears-border pears-surface px-4 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold pears-text">
          <Layers className="h-3.5 w-3.5" />
          {isJa ? '分解ビュー（構造を広げて見る）' : 'Exploded View'}
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(explodeFactor * 100)}
          onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
          aria-label={isJa ? '3Dモデルの分解度' : 'Exploded view distance'}
          className="flex-1 accent-gray-900"
        />
        <span className="w-10 text-right font-mono text-[11px] pears-text-muted">
          {Math.round(explodeFactor * 100)}%
        </span>
      </div>

      {/* Guided Camera Steps */}
      {payload.steps && payload.steps.length > 0 && (
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold pears-text-muted">
            <Compass className="h-3.5 w-3.5" />
            {isJa ? '視点ガイド（ステップごとに確認）' : 'Guided Camera Steps'}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {payload.steps.map((step, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => jumpToStep(idx)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  activeStepIdx === idx
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'pears-border pears-card pears-text-body hover:border-gray-900'
                }`}
              >
                <p className="text-xs font-semibold">{step.title}</p>
                <p
                  className={`mt-1 text-[11px] leading-snug ${
                    activeStepIdx === idx ? 'text-gray-200' : 'pears-text-muted'
                  }`}
                >
                  {step.explanation}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Keyboard-Accessible 3D Part Chips + Selected Part Explanation */}
      <div className="space-y-2.5 rounded-xl border pears-border pears-card p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {payload.objects.map((obj) => (
            <button
              key={obj.id}
              type="button"
              onClick={() => setSelectedId(obj.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedObj?.id === obj.id
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'pears-border pears-surface pears-text-body hover:border-gray-900'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: obj.color }}
              />
              {obj.label}
            </button>
          ))}
        </div>

        {selectedObj && (
          <div className="border-t pears-border pt-2.5">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold pears-text">
              <BoxIcon className="h-4 w-4" style={{ color: selectedObj.color }} />
              {selectedObj.label}
            </p>
            <p className="mt-1 text-xs leading-relaxed pears-text-body">
              {selectedObj.description || payload.plainLanguageAlt}
            </p>
          </div>
        )}
      </div>

      <p className="text-xs pears-text-muted">
        <strong>{isJa ? '音声読み上げ用サマリー：' : 'Screen-reader summary: '}</strong>
        {payload.plainLanguageAlt}
      </p>
    </div>
  );
}
