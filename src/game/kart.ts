import * as THREE from 'three';

export interface SleighKartVisuals {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  driverGroup: THREE.Group;
  frontWheels: THREE.Group[];
  allWheels: THREE.Mesh[];
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
  giftSack: THREE.Group;
  dispose: () => void;
}

export interface KartPalette {
  bodyHex: number;
  trimHex: number;
  suitHex: number;
}

export function createSleighKart(palette: KartPalette, isPlayer: boolean): SleighKartVisuals {
  const disposables: Array<{ dispose: () => void }> = [];

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Materials with clear roughness/metalness contrast
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: palette.bodyHex,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trimHex,
    roughness: 0.2,
    metalness: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.15,
    metalness: 0.92,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.88,
    metalness: 0.05,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: palette.suitHex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const furMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.92,
    metalness: 0.0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    roughness: 0.65,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.55,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
  });

  disposables.push(paintMat, trimMat, chromeMat, tireMat, suitMat, furMat, skinMat, leatherMat, noseMat, flameMat);

  // 1. Sculpted sleigh hull using beveled ExtrudeGeometry
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.35, 0.25);
  hullShape.lineTo(1.15, 0.25);
  hullShape.quadraticCurveTo(1.65, 0.45, 1.55, 1.05);
  hullShape.lineTo(0.85, 0.95);
  hullShape.lineTo(0.45, 0.65);
  hullShape.lineTo(-0.75, 0.65);
  hullShape.quadraticCurveTo(-1.45, 1.15, -1.55, 1.35);
  hullShape.lineTo(-1.65, 0.55);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.4,
    bevelEnabled: true,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 2,
  });
  hullGeo.center();
  hullGeo.rotateY(-Math.PI / 2); // Forward is +Z
  disposables.push(hullGeo);

  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.position.set(0, 0.72, 0);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // 2. Curved brass sleigh runners on left & right flanks
  const runnerGeo = new THREE.BoxGeometry(0.12, 0.14, 3.2);
  disposables.push(runnerGeo);
  for (const sx of [-0.78, 0.78]) {
    const runner = new THREE.Mesh(runnerGeo, trimMat);
    runner.position.set(sx, 0.28, 0);
    bodyGroup.add(runner);
  }

  // 3. Glowing Rudolph Nose + Dual Headlights
  const noseGeo = new THREE.SphereGeometry(0.18, 12, 12);
  const noseMesh = new THREE.Mesh(noseGeo, noseMat);
  noseMesh.position.set(0, 0.92, 1.62);
  bodyGroup.add(noseMesh);
  disposables.push(noseGeo);

  // 4. Twin Chrome Turbo Exhausts + Flame Cones
  const pipeGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.85, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.18, 0.95, 10);
  flameGeo.rotateX(-Math.PI / 2);
  disposables.push(pipeGeo, flameGeo);

  const pipeL = new THREE.Mesh(pipeGeo, chromeMat);
  pipeL.position.set(-0.42, 0.62, -1.55);
  const pipeR = pipeL.clone();
  pipeR.position.x = 0.42;

  const flameLeft = new THREE.Mesh(flameGeo, flameMat);
  flameLeft.position.set(-0.42, 0.62, -2.35);
  flameLeft.visible = false;
  const flameRight = new THREE.Mesh(flameGeo, flameMat);
  flameRight.position.set(0.42, 0.62, -2.35);
  flameRight.visible = false;
  bodyGroup.add(pipeL, pipeR, flameLeft, flameRight);

  // 5. Rear overflowing Gift Sack
  const giftSack = new THREE.Group();
  giftSack.position.set(0, 1.08, -1.02);
  const sackGeo = new THREE.SphereGeometry(0.48, 12, 10);
  const sackMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const sackMesh = new THREE.Mesh(sackGeo, sackMat);
  sackMesh.scale.set(1.15, 0.95, 0.95);
  const miniBoxGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  const gBox1 = new THREE.Mesh(miniBoxGeo, trimMat);
  gBox1.position.set(-0.2, 0.38, 0.05);
  gBox1.rotation.set(0.2, 0.4, 0.1);
  const gBox2 = new THREE.Mesh(miniBoxGeo, noseMat);
  gBox2.position.set(0.22, 0.35, -0.05);
  gBox2.rotation.set(-0.1, -0.3, 0.25);
  giftSack.add(sackMesh, gBox1, gBox2);
  bodyGroup.add(giftSack);
  disposables.push(sackGeo, sackMat, miniBoxGeo);

  // 6. Driver Santa (composite group that leans into turns!)
  const driverGroup = new THREE.Group();
  driverGroup.position.set(0, 0.82, -0.08);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.68, 12), suitMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.13, 12), leatherMat);
  belt.position.y = 0.24;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), skinMat);
  head.position.y = 0.82;
  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 10), furMat);
  beard.rotation.x = Math.PI * 0.85;
  beard.position.set(0, 0.72, 0.18);
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.07, 8, 14), furMat);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.y = 0.98;
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.46, 10), suitMat);
  hatCone.position.set(0, 1.2, -0.06);
  hatCone.rotation.x = -0.28;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), furMat);
  pom.position.set(0, 1.4, -0.16);
  driverGroup.add(torso, belt, head, beard, hatBrim, hatCone, pom);
  bodyGroup.add(driverGroup);

  // Steering wheel
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 16), leatherMat);
  wheelRing.position.set(0, 1.06, 0.56);
  wheelRing.rotation.x = -Math.PI / 3;
  bodyGroup.add(wheelRing);

  // 7. 4 Snow-Tire Wheels (front two steer!)
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.32, 12);
  hubGeo.rotateZ(Math.PI / 2);
  disposables.push(wheelGeo, hubGeo);

  const frontWheels: THREE.Group[] = [];
  const allWheels: THREE.Mesh[] = [];
  const wheelCoords: Array<[number, number, number, boolean]> = [
    [-0.96, 0.38, 1.02, true],
    [0.96, 0.38, 1.02, true],
    [-0.98, 0.4, -1.04, false],
    [0.98, 0.4, -1.04, false],
  ];

  for (const [wx, wy, wz, isFront] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, trimMat);
    tire.add(hub);
    pivot.add(tire);
    root.add(pivot);
    allWheels.push(tire);
    if (isFront) frontWheels.push(pivot);
  }

  // 8. Soft Radial Contact Shadow Plane grounded under kart
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(8, 15, 32, 0.55)');
  grad.addColorStop(1, 'rgba(8, 15, 32, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);

  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.8), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.08;
  root.add(shadowPlane);
  disposables.push(shadowTex, shadowMat);

  // Subtle player beacon ring on ground so you always spot your kart in a pack
  if (isPlayer) {
    const playerGlowMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const playerRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.68, 28), playerGlowMat);
    playerRing.rotation.x = -Math.PI / 2;
    playerRing.position.y = 0.09;
    root.add(playerRing);
    disposables.push(playerGlowMat);
  }

  return {
    root,
    bodyGroup,
    driverGroup,
    frontWheels,
    allWheels,
    flameLeft,
    flameRight,
    giftSack,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
