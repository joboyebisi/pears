'use client';

import {
  Interactive3DScenePayloadSchema,
  type Interactive3DScenePayload,
} from '@pears/shared';
import { generateHybridContent } from '@/lib/ai/hybrid-engine';
import {
  buildLanguageDirective,
  extractKeySentences,
  getSystemPrompt,
  makeId,
  parseJsonSafe,
  type HarnessContext,
  type HarnessRunResult,
} from './shared';

function buildFallback3DScene(ctx: HarnessContext): Interactive3DScenePayload {
  const isJa = ctx.outputLanguage === 'ja';
  const sentences = extractKeySentences(ctx.resourceContent, 4);
  const title = ctx.resourceTitle.slice(0, 60) || (isJa ? '3D STEMモデル' : 'Interactive 3D STEM Model');

  return {
    title,
    subtitle: isJa
      ? 'ドラッグで回転・各パーツをタップして仕組みを確認できます'
      : 'Drag to orbit, tap any 3D component to inspect, or slide Exploded View',
    domain: 'concept',
    showGrid: true,
    showAxes: true,
    objects: [
      {
        id: 'core',
        label: isJa ? '中心コア（主要概念）' : 'Core Concept',
        description: sentences[0] || `Central foundation of ${title}.`,
        shape: 'octahedron',
        position: [0, 0.8, 0],
        rotation: [0, 0, 0],
        scale: [1.1, 1.1, 1.1],
        color: '#111827',
        opacity: 1,
        metalness: 0.25,
        roughness: 0.35,
        explodeVector: [0, 1.2, 0],
      },
      {
        id: 'input_node',
        label: isJa ? '入力・前提条件' : 'Inputs & Conditions',
        description: sentences[1] || 'Starting parameters that feed into the system.',
        shape: 'box',
        position: [-2.6, 0.4, 0.4],
        rotation: [0, 0.2, 0],
        scale: [1.1, 0.85, 0.85],
        color: '#2563eb',
        opacity: 0.96,
        metalness: 0.15,
        roughness: 0.45,
        explodeVector: [-1.4, 0, 0.4],
      },
      {
        id: 'mechanism_ring',
        label: isJa ? '相互作用・変換プロセス' : 'Transformation Ring',
        description: sentences[2] || 'How inputs interact and transform inside the mechanism.',
        shape: 'torus',
        position: [0, 0.8, 0],
        rotation: [1.3, 0.2, 0],
        scale: [1.9, 1.9, 1.9],
        color: '#059669',
        opacity: 0.88,
        metalness: 0.2,
        roughness: 0.4,
        explodeVector: [0, -0.9, 0],
      },
      {
        id: 'output_node',
        label: isJa ? '出力・応用結果' : 'Output & Application',
        description: sentences[3] || 'Observable result or real-world STEM outcome.',
        shape: 'sphere',
        position: [2.6, 0.6, -0.4],
        rotation: [0, 0, 0],
        scale: [0.95, 0.95, 0.95],
        color: '#d97706',
        opacity: 1,
        metalness: 0.15,
        roughness: 0.35,
        explodeVector: [1.4, 0.3, -0.4],
      },
    ],
    connections: [
      { fromId: 'input_node', toId: 'core', color: '#475569', thickness: 0.06, label: 'feeds' },
      { fromId: 'core', toId: 'output_node', color: '#475569', thickness: 0.06, label: 'produces' },
    ],
    steps: [
      {
        title: isJa ? '1. 全体構造を見る' : '1. Overview of the System',
        explanation: sentences[0] || `Start with the full 3D spatial layout of ${title}.`,
        focusObjectId: 'core',
        cameraPosition: [0, 3.6, 6.8],
        target: [0, 0.6, 0],
      },
      {
        title: isJa ? '2. 入力と中心のつながり' : '2. Inputs Driving the Core',
        explanation: sentences[1] || 'Notice how starting variables enter the central structure.',
        focusObjectId: 'input_node',
        cameraPosition: [-4.5, 2.2, 4.2],
        target: [-1.2, 0.5, 0.2],
      },
      {
        title: isJa ? '3. 出力と結果' : '3. Resulting Outcome',
        explanation: sentences[3] || 'Follow the connection to see the final observable output.',
        focusObjectId: 'output_node',
        cameraPosition: [4.6, 2.2, 4.2],
        target: [1.3, 0.6, -0.2],
      },
    ],
    plainLanguageAlt: isJa
      ? `${title}の入力・中心コア・相互作用リング・出力を立体的に配置した3D学習モデルです。`
      : `Interactive 3D spatial model of ${title} showing inputs feeding a central core surrounded by a transformation ring leading to outputs.`,
  };
}

/**
 * Interactive3DSceneAgent
 * Informed by google/three-live (bounded declarative Three.js Scene IR with strict mesh/geometry safety),
 * moh4696/open-3d-skills (exploded view vectors + smooth camera viewpoint steps),
 * and bentossell/visualise (click-to-inspect conceptual annotations).
 */
export async function runInteractive3DSceneAgent(
  ctx: HarnessContext,
  extraInstruction = ''
): Promise<HarnessRunResult> {
  const isJa = ctx.outputLanguage === 'ja';
  const now = new Date().toISOString();
  const excerpt = ctx.resourceContent.slice(0, 18000);

  const prompt = `You are Pears Interactive3DSceneAgent (following google/three-live bounded Scene IR & open-3d-skills exploded-view rules).
Design an accurate, visually clear, calm 3D spatial model that helps a neurodivergent STEM student physically SEE and explore "${ctx.resourceTitle}" (${ctx.readingLevel} level).

STRICT SCENE BOUNDS:
1. Build 5 to 14 distinct 3D objects using ONLY shapes: "sphere", "box", "cylinder", "cone", "torus", "plane", "ring", "octahedron".
2. Place objects cleanly inside x/y/z range [-4, 4] with zero awkward overlapping unless intentionally nested (e.g. nucleus inside translucent cell membrane with opacity 0.25).
3. Use a calm, high-contrast scientific palette (hex strings like "#1e293b", "#2563eb", "#059669", "#d97706", "#7c3aed", "#dc2626", "#0891b2").
4. Include an "explodeVector": [ex, ey, ez] on each object (magnitude ~1.0–2.0 pointing outward from origin) so the student can slide the Exploded View control!
5. Connect related objects with "connections" (bonds, vectors, data buses, forces).
6. Include 3 guided "steps" with smooth "cameraPosition" (distance 5–8 from target), "target", "focusObjectId", short "title", and 1-sentence plain "explanation".
7. Set "showAxes": true for maths/physics/vectors/geometry, false otherwise. ${extraInstruction}

Return ONLY raw valid JSON:
{"title":"...","subtitle":"<= 12 words","domain":"molecule|geometry|architecture|biology|physics|circuit|concept","showGrid":true,"showAxes":false,"objects":[{"id":"o1","label":"<= 5 words","description":"<= 22 words","shape":"sphere","position":[0,0.5,0],"rotation":[0,0,0],"scale":[1,1,1],"color":"#2563eb","opacity":1,"metalness":0.15,"roughness":0.4,"explodeVector":[0,1.2,0]}],"connections":[{"fromId":"o1","toId":"o2","color":"#475569","thickness":0.06,"label":"optional"}],"steps":[{"title":"1. ...","explanation":"<= 22 words","focusObjectId":"o1","cameraPosition":[0,3.5,6.5],"target":[0,0.5,0]}],"plainLanguageAlt":"1-2 sentence screen-reader description"}

Source:
${excerpt}${buildLanguageDirective(ctx)}`;

  try {
    const res = await generateHybridContent({
      systemInstruction: getSystemPrompt(ctx),
      prompt,
      preferOnDevice: false,
      responseMimeType: 'application/json',
      maxOutputTokens: 3200,
    });

    const parsed = Interactive3DScenePayloadSchema.parse(parseJsonSafe(res.text));
    const validIds = new Set(parsed.objects.map((o) => o.id));
    const safeConnections = parsed.connections.filter(
      (c) => validIds.has(c.fromId) && validIds.has(c.toId) && c.fromId !== c.toId
    );

    const payload: Interactive3DScenePayload = {
      ...parsed,
      connections: safeConnections,
      steps:
        parsed.steps.length > 0
          ? parsed.steps
          : [
              {
                title: isJa ? '全体を見る' : 'Explore the 3D Model',
                explanation: parsed.plainLanguageAlt,
                focusObjectId: parsed.objects[0]?.id,
                cameraPosition: [0, 3.8, 7],
                target: [0, 0.5, 0],
              },
            ],
    };

    return {
      chatReply: isJa
        ? '右側にインタラクティブ3Dモデルを作成しました。ドラッグで回転し、分解スライダーやパーツ選択で立体的に理解できます。'
        : 'Interactive 3D model ready on the right. Drag to orbit, tap parts to inspect, or try Exploded View.',
      inferenceSource: res.inferenceSource,
      agentName: 'Interactive3DSceneAgent',
      artifact: {
        id: makeId('art'),
        type: 'interactive_3d',
        title: isJa ? `${ctx.resourceTitle} — 3Dモデル` : `${ctx.resourceTitle} — Interactive 3D`,
        payload,
        inferenceSource: res.inferenceSource,
        agentName: 'Interactive3DSceneAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  } catch {
    const fallback = buildFallback3DScene(ctx);
    return {
      chatReply: isJa
        ? '右側にインタラクティブ3Dモデルを用意しました。ドラッグで自由に回転できます。'
        : 'Interactive 3D STEM scene ready on the right. Drag to rotate and tap parts to inspect.',
      inferenceSource: 'on_device',
      agentName: 'Interactive3DSceneAgent',
      artifact: {
        id: makeId('art'),
        type: 'interactive_3d',
        title: isJa ? `${ctx.resourceTitle} — 3Dモデル` : `${ctx.resourceTitle} — Interactive 3D`,
        payload: fallback,
        inferenceSource: 'on_device',
        agentName: 'Interactive3DSceneAgent',
        readingLevel: ctx.readingLevel,
        createdAt: now,
      },
    };
  }
}
