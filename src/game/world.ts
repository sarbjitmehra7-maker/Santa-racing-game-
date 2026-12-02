import * as THREE from 'three';
import { ChristmasStreetTrack } from './track';

export interface HouseTarget {
  id: number;
  name: string;
  side: 'left' | 'right';
  trackT: number;
  housePosition: THREE.Vector3;
  dropPosition: THREE.Vector3;
  porchPosition: THREE.Vector3;
  colliderRadius: number;
  deliveredByPlayer: boolean;
  deliveredByIds: Set<string>;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  deliveredGiftPile: THREE.Group;
}

export interface SmashableProp {
  id: number;
  kind: 'snowman' | 'crate';
  mesh: THREE.Group;
  position: THREE.Vector3;
  radius: number;
  active: boolean;
  respawnTimer: number;
}

export interface StaticCollider {
  x: number;
  z: number;
  radius: number;
}

const HOUSE_NAMES = [
  '12 Holly Lane',
  '24 Gingerbread Ct',
  '36 Candy Cane Ave',
  '48 Mistletoe Way',
  '60 Frosty Gables',
  '72 Evergreen Manor',
  '84 Tinsel Terrace',
  '96 Peppermint Pl',
  '108 Starlight Lodge',
  '120 Snowflake Chalet',
  '132 Cocoa Cottage',
  '144 North Pole Row',
];

const HOUSE_WALL_COLORS = [0x991b1b, 0x1e3a5f, 0x14532d, 0x7c2d12, 0x4c1d95, 0x854d0e];

export class ChristmasWorld {
  public readonly group = new THREE.Group();
  public readonly houses: HouseTarget[] = [];
  public readonly smashables: SmashableProp[] = [];
  public readonly colliders: StaticCollider[] = [];
  private readonly animatedLights: THREE.Mesh[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(track: ChristmasStreetTrack, maxAnisotropy: number) {
    this.buildSnowGround(maxAnisotropy);
    this.buildSkyAndMoon();
    this.build12DecoratedHouses(track);
    this.buildStreetLampsAndGarlands(track);
    this.buildPineForest(track);
    this.buildSmashableProps(track);
  }

  private buildSnowGround(maxAnisotropy: number): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3200; i++) {
      const shade = 225 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgb(${shade - 6}, ${shade}, 255)`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }

    const snowTex = new THREE.CanvasTexture(canvas);
    snowTex.colorSpace = THREE.SRGBColorSpace;
    snowTex.wrapS = THREE.RepeatWrapping;
    snowTex.wrapT = THREE.RepeatWrapping;
    snowTex.repeat.set(90, 90);
    snowTex.anisotropy = maxAnisotropy;

    const groundGeo = new THREE.CircleGeometry(1400, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: snowTex,
      color: 0xe6f0ff,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Gentle distant perimeter snow hills so world has natural horizon
    const hillGeo = new THREE.ConeGeometry(90, 38, 9);
    const hillMat = new THREE.MeshStandardMaterial({ color: 0xcbdcf7, roughness: 0.94, metalness: 0.0 });
    const hillCount = 26;
    const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < hillCount; i++) {
      const angle = (i / hillCount) * Math.PI * 2;
      const dist = 540 + (i % 3) * 85;
      dummy.position.set(Math.cos(angle) * dist + 140, 14, Math.sin(angle) * dist - 40);
      dummy.scale.set(1.2 + (i % 4) * 0.35, 0.8 + (i % 3) * 0.45, 1.1 + (i % 2) * 0.3);
      dummy.rotation.y = angle;
      dummy.updateMatrix();
      hills.setMatrixAt(i, dummy.matrix);
    }
    hills.instanceMatrix.needsUpdate = true;
    hills.computeBoundingSphere();
    this.group.add(hills);

    this.disposables.push(snowTex, groundGeo, groundMat, hillGeo, hillMat);
  }

  private buildSkyAndMoon(): void {
    // Twinkling winter starfield dome
    const starCount = 700;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 820;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta) + 120;
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 40;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 40;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 2.6,
      sizeAttenuation: true,
      fog: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    this.group.add(stars);

    // Glowing winter full moon
    const moonGeo = new THREE.SphereGeometry(28, 24, 24);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-340, 260, -480);
    this.group.add(moon);

    this.disposables.push(starGeo, starMat, moonGeo, moonMat);
  }

  private build12DecoratedHouses(track: ChristmasStreetTrack): void {
    // Shared materials & geometries for crisp performance
    const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88, metalness: 0.02 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.55 });
    const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });
    const wreathMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.15 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      transparent: true,
      opacity: 0.72,
    });
    const treeGreenMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.72 });
    const treeStarMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const bulbColors = [0xef4444, 0x22c55e, 0xfbbf24, 0x38bdf8];
    const bulbMats = bulbColors.map(
      (c) =>
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 2.0,
          roughness: 0.25,
        })
    );

    const bulbGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const wreathGeo = new THREE.TorusGeometry(0.45, 0.13, 8, 16);
    const ringGeo = new THREE.RingGeometry(2.7, 3.35, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const beaconGeo = new THREE.OctahedronGeometry(0.75, 0);

    this.disposables.push(
      snowRoofMat,
      darkWoodMat,
      doorMat,
      chimneyMat,
      wreathMat,
      bowMat,
      windowGlowMat,
      treeGreenMat,
      treeStarMat,
      bulbGeo,
      wreathGeo,
      ringGeo,
      beaconGeo,
      ...bulbMats
    );

    const houseCount = 12;
    for (let i = 0; i < houseCount; i++) {
      // Spread 12 houses smoothly across the 1.5km street, alternating Left & Right sides!
      const t = (i + 0.55) / houseCount;
      const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
      const sideSign = side === 'right' ? 1 : -1;
      const sample = track.getSampleAtT(t);

      // House sits nicely off the sidewalk (~21.5m from road center)
      const houseDist = track.roadWidth / 2 + track.sidewalkWidth + 10.2;
      const housePos = sample.point.clone().addScaledVector(sample.right, sideSign * houseDist);
      housePos.y = 0;

      // Drop zone sits right at the front yard / curb edge (~10.5m from road center)
      const dropDist = track.roadWidth / 2 + 2.8;
      const dropPos = sample.point.clone().addScaledVector(sample.right, sideSign * dropDist);
      dropPos.y = 0.12;

      const houseGroup = new THREE.Group();
      houseGroup.position.copy(housePos);
      // Face toward the street!
      const toStreet = sample.point.clone().sub(housePos);
      const facingYaw = Math.atan2(toStreet.x, toStreet.z);
      houseGroup.rotation.y = facingYaw;

      const wallColor = HOUSE_WALL_COLORS[i % HOUSE_WALL_COLORS.length];
      const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.78 });
      this.disposables.push(wallMat);

      // 1. Main house walls (grounded bottom-center)
      const bodyW = 11.4;
      const bodyH = 5.4;
      const bodyD = 8.4;
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), wallMat);
      bodyMesh.position.y = bodyH / 2;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      houseGroup.add(bodyMesh);

      // 2. Cozy snowy pitched gable roof (triangular prism)
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-bodyW / 2 - 0.9, 0);
      roofShape.lineTo(bodyW / 2 + 0.9, 0);
      roofShape.lineTo(0, 3.8);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: bodyD + 1.8,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.12,
        bevelSegments: 2,
      });
      roofGeo.center();
      const roofMesh = new THREE.Mesh(roofGeo, snowRoofMat);
      roofMesh.position.y = bodyH + 1.85;
      roofMesh.castShadow = true;
      houseGroup.add(roofMesh);

      // 3. Brick chimney with snow cap
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.2, 1.3), chimneyMat);
      chimney.position.set(3.4, bodyH + 2.8, -1.5);
      chimney.castShadow = true;
      const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 1.5), snowRoofMat);
      chimneySnow.position.set(3.4, bodyH + 4.45, -1.5);
      houseGroup.add(chimney, chimneySnow);

      // 4. Front porch + wooden columns
      const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 2.2), darkWoodMat);
      porchDeck.position.set(0, 0.18, bodyD / 2 + 1.0);
      const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.32, 2.5), snowRoofMat);
      porchRoof.position.set(0, 3.6, bodyD / 2 + 1.05);
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.24), darkWoodMat);
      postL.position.set(-1.9, 1.8, bodyD / 2 + 1.9);
      const postR = postL.clone();
      postR.position.x = 1.9;
      houseGroup.add(porchDeck, porchRoof, postL, postR);

      // 5. Front door + Christmas Wreath + Red Bow
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.8, 0.2), doorMat);
      door.position.set(0, 1.55, bodyD / 2 + 0.08);
      const wreath = new THREE.Mesh(wreathGeo, wreathMat);
      wreath.position.set(0, 2.05, bodyD / 2 + 0.22);
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.16), bowMat);
      bow.position.set(0, 1.62, bodyD / 2 + 0.28);
      houseGroup.add(door, wreath, bow);

      // 6. Glowing front picture windows + VISIBLE CHRISTMAS TREE INSIDE WINDOW!
      for (const wx of [-3.4, 3.4]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.4, 0.22), darkWoodMat);
        frame.position.set(wx, 2.35, bodyD / 2 + 0.05);

        // Recessed warm interior alcove behind glass so tree glows warmly inside!
        const interiorBack = new THREE.Mesh(
          new THREE.PlaneGeometry(2.3, 2.0),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b })
        );
        interiorBack.position.set(wx, 2.35, bodyD / 2 + 0.09);

        // 3D Christmas Tree inside the window
        const treeGroup = new THREE.Group();
        treeGroup.position.set(wx, 1.45, bodyD / 2 + 0.14);
        const tier1 = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.85, 8), treeGreenMat);
        tier1.position.y = 0.42;
        const tier2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.72, 8), treeGreenMat);
        tier2.position.y = 0.88;
        const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.56, 8), treeGreenMat);
        tier3.position.y = 1.28;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), treeStarMat);
        star.position.y = 1.62;
        // Tiny glowing ornaments on indoor tree
        const orn1 = new THREE.Mesh(bulbGeo, bulbMats[0]);
        orn1.scale.setScalar(0.42);
        orn1.position.set(0.22, 0.52, 0.26);
        const orn2 = new THREE.Mesh(bulbGeo, bulbMats[2]);
        orn2.scale.setScalar(0.42);
        orn2.position.set(-0.18, 0.92, 0.22);
        treeGroup.add(tier1, tier2, tier3, star, orn1, orn2);

        const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.05), windowGlowMat);
        glass.position.set(wx, 2.35, bodyD / 2 + 0.22);

        houseGroup.add(frame, interiorBack, treeGroup, glass);
      }

      // 7. Multicolored Roof Lights along front eaves + gable peak
      const bulbCount = 11;
      for (let b = 0; b < bulbCount; b++) {
        const bx = -bodyW / 2 - 0.5 + (b / (bulbCount - 1)) * (bodyW + 1.0);
        const bulb = new THREE.Mesh(bulbGeo, bulbMats[(b + i) % bulbMats.length]);
        bulb.position.set(bx, bodyH + 0.05, bodyD / 2 + 0.85);
        houseGroup.add(bulb);
        this.animatedLights.push(bulb);
      }
      // Gable slope lights
      for (let g = 1; g <= 4; g++) {
        const frac = g / 5;
        const gx = (1 - frac) * (bodyW / 2 + 0.6);
        const gy = bodyH + frac * 3.5;
        const bL = new THREE.Mesh(bulbGeo, bulbMats[(g + i) % bulbMats.length]);
        bL.position.set(-gx, gy, bodyD / 2 + 0.92);
        const bR = new THREE.Mesh(bulbGeo, bulbMats[(g + i + 2) % bulbMats.length]);
        bR.position.set(gx, gy, bodyD / 2 + 0.92);
        houseGroup.add(bL, bR);
      }

      // 8. Porch delivered gift pile (hidden until player delivers!)
      const deliveredGiftPile = new THREE.Group();
      deliveredGiftPile.position.set(0, 0.36, bodyD / 2 + 1.1);
      deliveredGiftPile.visible = false;
      const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), bulbMats[0]);
      g1.position.set(-0.45, 0.35, 0);
      const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.75), bulbMats[1]);
      g2.position.set(0.45, 0.42, 0.1);
      const g3 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), bulbMats[2]);
      g3.position.set(0, 0.95, 0);
      deliveredGiftPile.add(g1, g2, g3);
      houseGroup.add(deliveredGiftPile);

      this.group.add(houseGroup);
      this.colliders.push({ x: housePos.x, z: housePos.z, radius: 6.4 });

      // 9. Street-side Golden Delivery Ring + Beacon Marker
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.copy(dropPos);
      this.group.add(ringMesh);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.6,
        roughness: 0.25,
      });
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(dropPos.x, 3.2, dropPos.z);
      this.group.add(beaconMesh);
      this.disposables.push(ringMat, beaconMat);

      const porchWorld = new THREE.Vector3(0, 1.5, bodyD / 2 + 1.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), facingYaw).add(housePos);

      this.houses.push({
        id: i + 1,
        name: HOUSE_NAMES[i],
        side,
        trackT: t,
        housePosition: housePos.clone(),
        dropPosition: dropPos.clone(),
        porchPosition: porchWorld,
        colliderRadius: 6.4,
        deliveredByPlayer: false,
        deliveredByIds: new Set<string>(),
        ringMesh,
        beaconMesh,
        deliveredGiftPile,
      });
    }
  }

  private buildStreetLampsAndGarlands(track: ChristmasStreetTrack): void {
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 5.4, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.7 });
    const globeGeo = new THREE.SphereGeometry(0.36, 12, 12);
    const globeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    const ribbonGeo = new THREE.TorusGeometry(0.16, 0.05, 6, 12);
    ribbonGeo.rotateX(Math.PI / 2);

    this.disposables.push(poleGeo, poleMat, globeGeo, globeMat, ribbonMat, ribbonGeo);

    const lampCount = 56;
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount * 2);
    const globes = new THREE.InstancedMesh(globeGeo, globeMat, lampCount * 2);
    const ribbons = new THREE.InstancedMesh(ribbonGeo, ribbonMat, lampCount * 2);
    const dummy = new THREE.Object3D();

    let idx = 0;
    for (let i = 0; i < lampCount; i++) {
      const s = track.getSampleAtT(i / lampCount);
      for (const side of [-1, 1]) {
        const pos = s.point.clone().addScaledVector(s.right, side * (track.roadWidth / 2 + 2.1));
        dummy.position.set(pos.x, 2.7, pos.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(pos.x, 5.55, pos.z);
        dummy.updateMatrix();
        globes.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(pos.x, 3.6, pos.z);
        dummy.updateMatrix();
        ribbons.setMatrixAt(idx, dummy.matrix);

        idx++;
      }
    }
    poles.instanceMatrix.needsUpdate = true;
    globes.instanceMatrix.needsUpdate = true;
    ribbons.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    globes.computeBoundingSphere();
    ribbons.computeBoundingSphere();
    this.group.add(poles, globes, ribbons);

    // Overhead festive garlands at 4 scenic points along the street
    const garlandTs = [0.18, 0.40, 0.65, 0.86];
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.8 });
    this.disposables.push(pineMat);

    garlandTs.forEach((t) => {
      const s = track.getSampleAtT(t);
      const arch = new THREE.Group();
      arch.position.copy(s.point);
      arch.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-track.roadWidth / 2 - 2.1, 5.5, 0),
        new THREE.Vector3(0, 4.6, 0),
        new THREE.Vector3(track.roadWidth / 2 + 2.1, 5.5, 0),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.24, 6, false);
      this.disposables.push(tubeGeo);
      const garland = new THREE.Mesh(tubeGeo, pineMat);
      arch.add(garland);

      for (let b = -3; b <= 3; b++) {
        const bulb = new THREE.Mesh(globeGeo, globeMat);
        bulb.scale.setScalar(0.45);
        bulb.position.set(b * 2.4, 4.65 + Math.abs(b) * 0.14, 0);
        arch.add(bulb);
      }
      this.group.add(arch);
    });
  }

  private buildPineForest(track: ChristmasStreetTrack): void {
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 2.4, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const cone1Geo = new THREE.ConeGeometry(2.6, 4.2, 8);
    const cone2Geo = new THREE.ConeGeometry(1.9, 3.6, 8);
    const snowCapGeo = new THREE.ConeGeometry(1.45, 2.2, 8);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });

    this.disposables.push(trunkGeo, trunkMat, cone1Geo, cone2Geo, snowCapGeo, pineMat, snowMat);

    const maxTrees = 320;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
    const cones1 = new THREE.InstancedMesh(cone1Geo, pineMat, maxTrees);
    const cones2 = new THREE.InstancedMesh(cone2Geo, pineMat, maxTrees);
    const caps = new THREE.InstancedMesh(snowCapGeo, snowMat, maxTrees);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let count = 0;

    // Seeded placement outside the road + house buffer
    for (let i = 0; i < 650 && count < maxTrees; i++) {
      const rx = -140 + ((i * 73) % 640);
      const rz = -420 + ((i * 137) % 760);

      const closest = track.getClosestSample(rx, rz);
      const dist = Math.sqrt(closest.distSq);
      // Keep trees outside road + sidewalk + front yards (34m buffer from centerline)
      if (dist < 36) continue;

      const scale = 0.85 + ((i * 19) % 30) / 100; // ±15% natural variation
      const yaw = (i * 0.7) % (Math.PI * 2);

      dummy.position.set(rx, 1.2 * scale, rz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(count, dummy.matrix);

      dummy.position.set(rx, 3.6 * scale, rz);
      dummy.updateMatrix();
      cones1.setMatrixAt(count, dummy.matrix);

      dummy.position.set(rx, 5.8 * scale, rz);
      dummy.updateMatrix();
      cones2.setMatrixAt(count, dummy.matrix);

      dummy.position.set(rx, 6.7 * scale, rz);
      dummy.updateMatrix();
      caps.setMatrixAt(count, dummy.matrix);

      color.setHSL(0.38 + ((i % 7) - 3) * 0.01, 0.55, 0.19 + (i % 5) * 0.025);
      cones1.setColorAt(count, color);
      cones2.setColorAt(count, color);
      count++;
    }

    trunks.count = count;
    cones1.count = count;
    cones2.count = count;
    caps.count = count;
    trunks.instanceMatrix.needsUpdate = true;
    cones1.instanceMatrix.needsUpdate = true;
    cones2.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (cones1.instanceColor) cones1.instanceColor.needsUpdate = true;
    if (cones2.instanceColor) cones2.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    cones1.computeBoundingSphere();
    cones2.computeBoundingSphere();
    caps.computeBoundingSphere();

    this.group.add(trunks, cones1, cones2, caps);
  }

  private buildSmashableProps(track: ChristmasStreetTrack): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    this.disposables.push(snowMat, scarfMat, hatMat, carrotMat, crateMat, ribbonMat);

    const propCount = 24;
    for (let i = 0; i < propCount; i++) {
      const t = (i + 0.25) / propCount;
      const s = track.getSampleAtT(t);
      const isCrate = i % 3 === 0;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const offset = isCrate ? sideSign * 4.5 : sideSign * (track.roadWidth / 2 + 1.5);
      const pos = s.point.clone().addScaledVector(s.right, offset);
      pos.y = 0;

      const g = new THREE.Group();
      g.position.copy(pos);

      if (isCrate) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), crateMat);
        box.position.y = 0.75;
        box.castShadow = true;
        const rib1 = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.22, 1.46), ribbonMat);
        rib1.position.y = 0.75;
        const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.46, 1.46), ribbonMat);
        rib2.position.y = 0.75;
        g.add(box, rib1, rib2);
      } else {
        // 4-part Snowman
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 12), snowMat);
        b1.position.y = 0.65;
        b1.castShadow = true;
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), snowMat);
        b2.position.y = 1.55;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 12), snowMat);
        head.position.y = 2.25;
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.09, 6, 12), scarfMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 1.95;
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 8), carrotMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(0, 2.25, 0.42);
        const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 10), hatMat);
        hat.position.y = 2.68;
        g.add(b1, b2, head, scarf, nose, hat);
      }

      this.group.add(g);
      this.smashables.push({
        id: i,
        kind: isCrate ? 'crate' : 'snowman',
        mesh: g,
        position: pos,
        radius: 1.5,
        active: true,
        respawnTimer: 0,
      });
    }
  }

  public update(elapsed: number, dt: number): void {
    // Twinkle house roof lights gently & pulse undelivered house beacons
    for (let i = 0; i < this.houses.length; i++) {
      const h = this.houses[i];
      if (!h.deliveredByPlayer) {
        h.beaconMesh.rotation.y += dt * 2.2;
        h.beaconMesh.position.y = 3.1 + Math.sin(elapsed * 3.2 + i) * 0.45;
        const scale = 0.94 + Math.sin(elapsed * 4 + i) * 0.08;
        h.ringMesh.scale.set(scale, 1, scale);
      } else {
        h.beaconMesh.visible = false;
      }
    }

    // Rotate nitro crates & respawn smashed props after 14s
    for (let i = 0; i < this.smashables.length; i++) {
      const prop = this.smashables[i];
      if (prop.active) {
        if (prop.kind === 'crate') {
          prop.mesh.rotation.y += dt * 1.8;
          prop.mesh.position.y = Math.sin(elapsed * 3 + i) * 0.16;
        }
      } else {
        prop.respawnTimer -= dt;
        if (prop.respawnTimer <= 0) {
          prop.active = true;
          prop.mesh.visible = true;
        }
      }
    }
  }

  public markHouseDeliveredByPlayer(house: HouseTarget): void {
    if (house.deliveredByPlayer) return;
    house.deliveredByPlayer = true;
    house.deliveredGiftPile.visible = true;
    house.beaconMesh.visible = false;
    const mat = house.ringMesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(0x22c55e);
    mat.opacity = 0.45;
    house.ringMesh.scale.set(1, 1, 1);
  }

  public reset(): void {
    for (const h of this.houses) {
      h.deliveredByPlayer = false;
      h.deliveredByIds.clear();
      h.deliveredGiftPile.visible = false;
      h.beaconMesh.visible = true;
      const mat = h.ringMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(0xfbbf24);
      mat.opacity = 0.85;
    }
    for (const p of this.smashables) {
      p.active = true;
      p.respawnTimer = 0;
      p.mesh.visible = true;
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
