import { Canvas, useFrame } from "@react-three/fiber";

import {
  OrbitControls,
  Environment,
  useGLTF
} from "@react-three/drei";

import {
  useEffect,
  useRef,
  useState,
  useMemo
} from "react";

// =============================================================================
// MORPH INDEX MAP
// This avatar uses a CUSTOM morph ordering (not standard RPM). Indices below
// were verified using morph_tester.html. The avatar exposes 42 morphs total
// but only a handful map to recognizable expressions — visemes are not
// laid out in the standard RPM order, so full Azure-style lip-sync is not
// available out of the box. We get speaking (jaw flap), blinking, smiling.
//
// Verified indices:
//   0  jawOpen           — hinges the jaw open
//   1  mouthSmile        — full smile, both corners, teeth visible
//   2  eyeBlinkRight     — closes right eye
//   3  eyeBlinkLeft      — closes left eye
//   4  mouthPress (PP)   — lips pressed together (closed-mouth)
//   5  mouthPress (PP)   — lip-press variant
//
// Indices 6–41 are unmapped — slide them in the tester later if you want
// brows, visemes, cheek puff, etc. For now we have what we need.
// =============================================================================

const MORPH_INDEX = {
  // === HIGH-CONFIDENCE (verified or strongly inferred) ===
  jawOpen:          0,    // verified
  mouthSmile:       1,    // verified — both sides at once
  eyeBlinkRight:    2,    // verified
  eyeBlinkLeft:     3,    // verified
  viseme_PP:        4,    // verified — lip press (P/B/M)
  viseme_aa:        12,   // verified — wide mouth-open shape
  viseme_O:         14,   // wide+rounded mouth-open shape
  mouthPucker:      34,   // pure pucker, forward push
  browDownRight:    19,   // RIGHT brow lowers
  browDownLeft:     20,   // LEFT brow lowers
  browInnerUp:      21,   // verified — inner brow raise (worried/thinking)
  eyeSquintRight:   26,   // RIGHT eye squint
  eyeSquintLeft:    27,   // LEFT eye squint

  // === ALIASES so existing code keeps working ===
  mouthSmileLeft:   1,
  mouthSmileRight:  1
  // mouthOpen: undefined → use jawOpen or visemes

  // === MEDIUM-CONFIDENCE (inferred from deformation pattern) ===
  // Uncomment after visually verifying each in morph_tester.html.
  // mouthShrugLower:     5,
  // mouthFunnel:         6,
  // mouthClose:          7,
  // jawForward:          10,
  // viseme_DD:           13,   // tongue-up shape, used for d/t/n/l
  // browOuterUpRight:    22,
  // browOuterUpLeft:     23,
  // mouthFrownRight:     38,
  // mouthFrownLeft:      39
};

// Azure viseme id (0–14) -> morph index. Now we have real shapes for the
// most common phonemes; the rest still fall back to jawOpen.
// Azure viseme ID reference: 0=sil, 1=PP, 2=FF, 3=TH, 4=DD, 5=kk, 6=CH,
//                            7=SS, 8=nn, 9=RR, 10=aa, 11=E, 12=I, 13=O, 14=U
const VISEME_ID_TO_INDEX = [
  null,                       // 0  sil    → mouth closed (no morph)
  MORPH_INDEX.viseme_PP,      // 1  PP     → lip press ✓
  MORPH_INDEX.viseme_PP,      // 2  FF     → reuse lip press (closest)
  MORPH_INDEX.viseme_aa,      // 3  TH     → reuse aa
  MORPH_INDEX.jawOpen,        // 4  DD     → light jaw open
  MORPH_INDEX.jawOpen,        // 5  kk     → light jaw open
  MORPH_INDEX.viseme_O,       // 6  CH     → rounded shape ✓
  MORPH_INDEX.viseme_aa,      // 7  SS     → narrow aa (best fit)
  MORPH_INDEX.jawOpen,        // 8  nn     → jaw open
  MORPH_INDEX.viseme_O,       // 9  RR     → rounded
  MORPH_INDEX.viseme_aa,      // 10 aa     → wide open ✓
  MORPH_INDEX.viseme_aa,      // 11 E      → reuse aa
  MORPH_INDEX.viseme_PP,      // 12 I      → narrow (lip-press analog)
  MORPH_INDEX.viseme_O,       // 13 O      → rounded ✓
  MORPH_INDEX.mouthPucker     // 14 U      → tight pucker ✓
];

// (Legacy placeholders kept commented for reference; do not enable.)
/*
const VISEME_ID_TO_INDEX_RPM_STANDARD = [
  MORPH_INDEX.viseme_sil,
  MORPH_INDEX.viseme_PP,
  MORPH_INDEX.viseme_FF,
  MORPH_INDEX.viseme_TH,
  MORPH_INDEX.viseme_DD,
  MORPH_INDEX.viseme_kk,
  MORPH_INDEX.viseme_CH,
  MORPH_INDEX.viseme_SS,
  MORPH_INDEX.viseme_nn,
  MORPH_INDEX.viseme_RR,
  MORPH_INDEX.viseme_aa,
  MORPH_INDEX.viseme_E,
  MORPH_INDEX.viseme_I,
  MORPH_INDEX.viseme_O,
  MORPH_INDEX.viseme_U
];
*/

// =============================================================================

function AvatarModel({
  speaking,
  emotion,
  currentViseme
}) {

  const group = useRef();

  const { scene } =
    useGLTF("/avatar.glb");

  const [blink, setBlink] =
    useState(false);

  // Collect ALL meshes with morph targets (RPM splits across Head + Teeth).
  // useMemo so we walk the scene graph once per GLB load.
  const morphMeshes = useMemo(() => {

    const meshes = [];

    scene.traverse((child) => {

      // COLLECT MORPH-BEARING MESHES

      if (
        child.isMesh &&
        child.morphTargetInfluences
      ) {

        meshes.push(child);
      }

      // (We intentionally do NOT do bone fixes inside this traverse anymore.
      //  isBone is unreliable on RPM GLBs; we do bone fixes in a separate
      //  pass below using a name-based map.)
    });

    // --- BONE POSE FIX ---
    // Build a name->object map by walking the whole scene. We don't rely on
    // child.isBone because many GLB loaders import joints as plain Object3D,
    // which silently breaks isBone checks (this is the T-pose bug).
    const bonesByName = {};
    scene.traverse((o) => {
      if (o.name) bonesByName[o.name] = o;
    });

    // DEBUG — open the browser console to verify bones were found.
    // Remove these logs once the pose is dialed in.
    const wantedBones = [
      "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
      "RightShoulder", "RightArm", "RightForeArm", "RightHand"
    ];
    console.log(
      "[Avatar3D] bones found:",
      wantedBones.reduce((acc, n) => {
        acc[n] = !!bonesByName[n];
        return acc;
      }, {})
    );

    // Helper: set rotation only if the bone exists.
    const poseBone = (name, x, y, z) => {
      const b = bonesByName[name];
      if (!b) return;
      if (x !== undefined) b.rotation.x = x;
      if (y !== undefined) b.rotation.y = y;
      if (z !== undefined) b.rotation.z = z;
    };

    // ARMS — drop from T-pose to relaxed at-sides.
    // On this rig, the "swing arm down" axis is x (NOT z as on Mixamo).
    // poseBone(name, x, y, z)
    poseBone("LeftArm",       1.10,  0.15,  0.10);
    poseBone("RightArm",      1.10, -0.15, -0.10);

    // FOREARMS — straighten them out so hands don't clasp in front.
    // Negative y here swings the forearm OUTWARD (away from the body).
    poseBone("LeftForeArm",  undefined, -0.15, undefined);
    poseBone("RightForeArm", undefined,  0.15, undefined);

    // HANDS — slight inward roll so palms don't face fully forward.
    poseBone("LeftHand",     undefined, undefined,  0.10);
    poseBone("RightHand",    undefined, undefined, -0.10);

    // FINGERS — curl them inward a little so they don't splay.
    // RPM finger naming: {Side}Hand{Finger}{1|2|3}, e.g. LeftHandIndex1.
    // Joint 1 = knuckle, 2 = middle, 3 = tip. We curl all three slightly.
    const fingers = ["Thumb", "Index", "Middle", "Ring", "Pinky"];
    for (const side of ["Left", "Right"]) {
      const sign = side === "Left" ? 1 : -1;
      for (const finger of fingers) {
        for (const joint of [1, 2, 3]) {
          // Thumbs curl on a different axis than the other fingers.
          if (finger === "Thumb") {
            poseBone(`${side}Hand${finger}${joint}`,
                     undefined,
                     sign * 0.25,
                     sign * 0.20);
          } else {
            poseBone(`${side}Hand${finger}${joint}`,
                     undefined,
                     undefined,
                     sign * 0.35);
          }
        }
      }
    }

    return meshes;

  }, [scene]);

  // Set a morph by INDEX on every mesh that has that index.
  // (Indices on Wolf3D_Head and Wolf3D_Teeth align for RPM avatars.)
  const setMorphByIndex = (idx, value) => {

    if (idx === undefined || idx === null) return;

    for (const mesh of morphMeshes) {

      if (idx < mesh.morphTargetInfluences.length) {
        mesh.morphTargetInfluences[idx] = value;
      }
    }
  };

  // Set by semantic name via MORPH_INDEX lookup.
  const setMorph = (name, value) => {

    setMorphByIndex(MORPH_INDEX[name], value);
  };

  // BLINK LOOP

  useEffect(() => {

    const interval =
      setInterval(() => {

        setBlink(true);

        setTimeout(() => {
          setBlink(false);
        }, 120);

      }, 3500);

    return () =>
      clearInterval(interval);

  }, []);

  // MAIN ANIMATION LOOP

  useFrame((state) => {

    if (!group.current) return;

    const t = state.clock.elapsedTime;

    // POSITION — locked, no floating motion.

    group.current.position.y = -1.12;

    // BREATHING scale removed for a steady portrait look.

    group.current.scale.y = 1;

    // RESET ROTATIONS so emotion blocks compose cleanly

    group.current.rotation.x = 0;
    group.current.rotation.y = 0;
    group.current.rotation.z = 0;

    // IDLE BODY SWAY

    group.current.rotation.y =
      Math.sin(t * 0.5) * 0.02;

    // HAPPY

    if (emotion === "happy") {

      group.current.rotation.y +=
        Math.sin(t * 2) * 0.08;
    }

    // THINKING

    if (emotion === "thinking") {

      group.current.rotation.z = -0.02;

      group.current.rotation.y +=
        Math.sin(t) * 0.04;
    }

    // EXPLAINING

    if (emotion === "explaining") {

      group.current.rotation.y +=
        Math.sin(t * 2) * 0.05;
    }

    // SPEAKING HEAD MOTION

    if (speaking) {

      group.current.rotation.x =
        Math.sin(t * 8) * 0.01;
    }

    // ---- FACIAL MORPHS ----
    // Reset every morph on every mesh, then re-apply this frame's targets.

    for (const mesh of morphMeshes) {

      mesh.morphTargetInfluences.fill(0);
    }

    // BLINK

    setMorph("eyeBlinkLeft", blink ? 1 : 0);
    setMorph("eyeBlinkRight", blink ? 1 : 0);

    // MOUTH — viseme has priority over jaw-flap fallback.

    if (
      currentViseme &&
      typeof currentViseme === "object" &&
      currentViseme.name
    ) {

      // Driven externally as { name: "viseme_aa", weight: 0.8 }

      setMorph(
        currentViseme.name,
        currentViseme.weight ?? 1
      );

    } else if (
      typeof currentViseme === "number" &&
      currentViseme >= 0 &&
      currentViseme < VISEME_ID_TO_INDEX.length
    ) {

      // Driven externally as Azure-style numeric viseme id 0–14

      setMorphByIndex(
        VISEME_ID_TO_INDEX[currentViseme],
        1
      );

    } else if (speaking) {

      // FALLBACK: jaw flap when speaking with no viseme data.

      setMorph(
        "jawOpen",
        (Math.sin(t * 18) + 1) / 2
      );

    } else {

      // Idle resting mouth

      setMorph("jawOpen", 0.02);
    }

    // HAPPY — smile + crinkled "smiling eyes" (eye squint)

    if (emotion === "happy") {

      setMorph("mouthSmile", 0.7);
      setMorph("eyeSquintLeft", 0.25);
      setMorph("eyeSquintRight", 0.25);
    }

    // THINKING — inner brow up + slight outer brow down (concentrated look)

    if (emotion === "thinking") {

      setMorph("browInnerUp", 0.5);
    }

    // EXPLAINING — slight mouth open + slight smile to look engaged.
    // Only if no viseme is driving the mouth.

    if (
      emotion === "explaining" &&
      !currentViseme
    ) {

      // Use real viseme_aa if available, else fall back to jawOpen.
      setMorph("viseme_aa", 0.15);
      setMorph("mouthSmile", 0.15);
    }

  });

  return (

    <primitive
      ref={group}
      object={scene}
      scale={0.88}
      position={[0, -1.12, 0]}
      rotation={[0, 0, 0]}
    />

  );
}

export default function Avatar3D({
  speaking,
  emotion,
  currentViseme
}) {

  return (

    <div
      style={{
        width: "100%",
        height: "100%"
      }}
    >

      <Canvas
        camera={{
          // CHEST-UP PORTRAIT, slight three-quarter angle
          // Pulled back and offset on x for a relaxed portrait look.
          position: [0.25, 0.50, 1.5],
          fov: 24
        }}
        style={{
          // Dark backdrop matches a video-call / news-anchor portrait look.
          // Adjust to whatever ties into your UI background.
          background:
            "radial-gradient(circle at 50% 40%, #1a2940 0%, #0a1220 80%)"
        }}
      >

        {/* LIGHTING */}

        <ambientLight intensity={2.2} />

        <directionalLight
          position={[2, 5, 5]}
          intensity={3}
        />

        <pointLight
          position={[-3, 2, 5]}
          intensity={2}
        />

        <spotLight
          position={[0, 6, 6]}
          angle={0.3}
          intensity={2.5}
        />

        {/* ENVIRONMENT */}

        <Environment preset="city" />

        {/* AVATAR */}

        <AvatarModel
          speaking={speaking}
          emotion={emotion}
          currentViseme={currentViseme}
        />

        {/* CONTROLS — locked to a small range around the face */}

        <OrbitControls
          target={[0, 0.50, 0]}
          enableZoom={false}
          autoRotate={false}
          enablePan={false}
          minPolarAngle={Math.PI / 2 - 0.15}
          maxPolarAngle={Math.PI / 2 + 0.15}
          minAzimuthAngle={-0.25}
          maxAzimuthAngle={0.25}
        />

      </Canvas>

    </div>
  );
}
