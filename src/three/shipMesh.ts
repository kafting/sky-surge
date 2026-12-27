import * as THREE from 'three';
import { ShipId } from '../types';
import { getShipDef } from '../data/ships';
import { createGlowTexture, createShadowBlobTexture } from './textures';

export const BALL_RADIUS = 0.62;

export interface ShipRig {
  root: THREE.Group;
  model: THREE.Group; // rolls around X/Z!
  orbitGroup: THREE.Group; // non-rolling halo/ring attachments!
  auraGroup: THREE.Group; // shadow + radial glow + crisp ring beneath ball
  auraMesh: THREE.Mesh; // crisp neon floor indicator ring
  auraGlowMat: THREE.MeshBasicMaterial;
  colorMaterials: THREE.MeshStandardMaterial[];
  spinRings: Array<{ mesh: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }>;
  shieldMesh: THREE.Mesh;
  surgeMesh: THREE.Mesh;
  accentColor: THREE.Color;
  baseHue: number;
}

export function buildShipRig(shipId: ShipId): ShipRig {
  const def = getShipDef(shipId);
  const root = new THREE.Group();
  const model = new THREE.Group();
  const orbitGroup = new THREE.Group();
  root.add(model, orbitGroup);

  const colorMaterials: THREE.MeshStandardMaterial[] = [];
  const spinRings: ShipRig['spinRings'] = [];

  // Glossy crystal-marble active-color material (updates live on Color Gate & Rainbow Fever!)
  const mainMat = new THREE.MeshPhysicalMaterial({
    color: def.accentHex,
    emissive: def.accentHex,
    emissiveIntensity: 0.32,
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
  });
  colorMaterials.push(mainMat);

  const glowBandMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: def.accentHex,
    emissiveIntensity: 1.45,
    roughness: 0.1,
    metalness: 0.25,
  });
  colorMaterials.push(glowBandMat);

  const darkTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0x161c30,
    metalness: 0.85,
    roughness: 0.2,
    clearcoat: 0.6,
    clearcoatRoughness: 0.14,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xebf2ff,
    metalness: 0.92,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  // Dedicated per-skin signature material NOT overwritten by active gameplay color!
  const signatureMat = new THREE.MeshStandardMaterial({
    color: def.accentHex,
    emissive: def.accentHex,
    emissiveIntensity: 0.95,
    metalness: 0.45,
    roughness: 0.18,
  });

  const accentColor = new THREE.Color(def.accentHex);
  const hsl = { h: 0, s: 0, l: 0 };
  accentColor.getHSL(hsl);
  const baseHue = hsl.h;

  const sphereGeo = new THREE.SphereGeometry(BALL_RADIUS, 36, 28);

  switch (shipId) {
    case 'valkyrie': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      const eq = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.01, 0.046, 10, 36), chromeMat);
      model.add(eq);
      const eq2 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.01, 0.038, 10, 36), glowBandMat);
      eq2.rotation.y = Math.PI / 2;
      model.add(eq2);
      break;
    }

    case 'sparrow': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      for (const ox of [-0.22, 0.22]) {
        const stripe = new THREE.Mesh(
          new THREE.TorusGeometry(Math.sqrt(BALL_RADIUS ** 2 - ox ** 2) + 0.012, 0.044, 10, 32),
          signatureMat,
        );
        stripe.rotation.y = Math.PI / 2;
        stripe.position.x = ox;
        model.add(stripe);
      }
      break;
    }

    case 'solaris': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.06, 10, 40), signatureMat);
      ring.rotation.x = Math.PI / 2 - 0.35;
      orbitGroup.add(ring);
      spinRings.push({ mesh: ring, axis: 'z', speed: 2.2 });
      break;
    }

    case 'viper': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.014, 0.036, 10, 36), signatureMat);
        rib.rotation.y = (i * Math.PI) / 3;
        model.add(rib);
      }
      break;
    }

    case 'kuro': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      const spikeGeo = new THREE.ConeGeometry(0.15, 0.36, 4);
      const dirs = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
      ];
      for (const [dx, dy, dz] of dirs) {
        const sp = new THREE.Mesh(spikeGeo, signatureMat);
        sp.position.set(dx * 0.66, dy * 0.66, dz * 0.66);
        sp.lookAt(dx * 2, dy * 2, dz * 2);
        sp.rotateX(Math.PI / 2);
        model.add(sp);
      }
      break;
    }

    case 'frostbite': {
      const dGeo = new THREE.IcosahedronGeometry(BALL_RADIUS + 0.02, 1);
      model.add(new THREE.Mesh(dGeo, mainMat));
      const wire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(BALL_RADIUS + 0.06, 1),
        new THREE.MeshBasicMaterial({ color: def.accentHex, wireframe: true, transparent: true, opacity: 0.78 }),
      );
      model.add(wire);
      break;
    }

    case 'nova_orb': {
      model.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 18), mainMat));
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 10, 36), chromeMat);
      orbitGroup.add(r1);
      spinRings.push({ mesh: r1, axis: 'x', speed: 2.2 });
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.05, 10, 36), signatureMat);
      orbitGroup.add(r2);
      spinRings.push({ mesh: r2, axis: 'y', speed: -2.6 });
      break;
    }

    case 'manta': {
      model.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), mainMat));
      const cage = new THREE.Mesh(
        new THREE.IcosahedronGeometry(BALL_RADIUS + 0.05, 0),
        new THREE.MeshStandardMaterial({
          color: def.accentHex,
          emissive: def.accentHex,
          emissiveIntensity: 0.85,
          metalness: 0.75,
          roughness: 0.2,
          wireframe: true,
        }),
      );
      model.add(cage);
      break;
    }

    case 'aurora': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      const pivot = new THREE.Group();
      for (const side of [-1, 1]) {
        const moon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), signatureMat);
        moon.position.set(side * 0.96, 0, 0);
        pivot.add(moon);
      }
      orbitGroup.add(pivot);
      spinRings.push({ mesh: pivot, axis: 'y', speed: 3.4 });
      break;
    }

    case 'titan': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      const band1 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.025, 0.085, 10, 24), signatureMat);
      band1.rotation.x = Math.PI / 2;
      const band2 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS + 0.025, 0.085, 10, 24), darkTrimMat);
      model.add(band1, band2);
      break;
    }

    case 'phantom': {
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.36,
        roughness: 0.06,
        metalness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      });
      model.add(new THREE.Mesh(sphereGeo, glassMat));
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), mainMat);
      model.add(core);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), signatureMat);
      orbitGroup.add(star);
      spinRings.push({ mesh: star, axis: 'y', speed: 3.8 });
      spinRings.push({ mesh: star, axis: 'x', speed: 2.0 });
      break;
    }

    case 'aether_crown': {
      model.add(new THREE.Mesh(sphereGeo, mainMat));
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.046, 10, 36), glowBandMat);
      r1.rotation.x = Math.PI / 2;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.042, 10, 36), signatureMat);
      r2.rotation.y = Math.PI / 4;
      const r3 = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.04, 10, 36), signatureMat);
      orbitGroup.add(r1, r2, r3);
      spinRings.push({ mesh: r1, axis: 'z', speed: 2.4 });
      spinRings.push({ mesh: r2, axis: 'x', speed: -2.0 });
      spinRings.push({ mesh: r3, axis: 'y', speed: 2.8 });
      break;
    }
  }

  // Grounded contact shadow + soft additive glow puddle + crisp thin neon ring
  const auraGroup = new THREE.Group();

  const shadowGeo = new THREE.PlaneGeometry(1.48, 1.48);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMesh = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: createShadowBlobTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  shadowMesh.position.y = -BALL_RADIUS + 0.02;

  const glowGeo = new THREE.PlaneGeometry(2.5, 2.5);
  glowGeo.rotateX(-Math.PI / 2);
  const auraGlowMat = new THREE.MeshBasicMaterial({
    color: def.accentHex,
    map: createGlowTexture(),
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowMesh = new THREE.Mesh(glowGeo, auraGlowMat);
  glowMesh.position.y = -BALL_RADIUS + 0.03;

  const auraGeo = new THREE.RingGeometry(0.74, 0.8, 48);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMesh = new THREE.Mesh(
    auraGeo,
    new THREE.MeshBasicMaterial({
      color: def.accentHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  auraMesh.position.y = -BALL_RADIUS + 0.04;

  auraGroup.add(shadowMesh, glowMesh, auraMesh);
  root.add(auraGroup);

  // Translucent hexagonal Shield Bubble
  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.96, 1),
    new THREE.MeshBasicMaterial({
      color: 0x38f3ff,
      wireframe: true,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Rainbow Fever outer glowing shell
  const surgeMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.98, 0.085, 10, 36),
    new THREE.MeshBasicMaterial({
      color: 0xffe44d,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    }),
  );
  surgeMesh.visible = false;
  root.add(surgeMesh);

  return {
    root,
    model,
    orbitGroup,
    auraGroup,
    auraMesh,
    auraGlowMat,
    colorMaterials,
    spinRings,
    shieldMesh,
    surgeMesh,
    accentColor,
    baseHue,
  };
}

export function applyBallColor(rig: ShipRig, color: THREE.Color): void {
  rig.accentColor.copy(color);
  for (let i = 0; i < rig.colorMaterials.length; i++) {
    const m = rig.colorMaterials[i];
    if (i === 0) {
      m.color.copy(color);
      m.emissive.copy(color);
    } else {
      m.emissive.copy(color);
    }
  }
  (rig.auraMesh.material as THREE.MeshBasicMaterial).color.copy(color);
  rig.auraGlowMat.color.copy(color);
}
