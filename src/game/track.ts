import * as THREE from 'three';

export interface TrackSample {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
}

export interface BoostPad {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  t: number;
  radius: number;
}

export interface JumpRamp {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  t: number;
  width: number;
  length: number;
  height: number;
}

export class ChristmasStreetTrack {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly lengthMeters: number;
  public readonly roadWidth = 16;
  public readonly sidewalkWidth = 3.6;
  public readonly samples: TrackSample[] = [];
  public readonly boostPads: BoostPad[] = [];
  public readonly ramps: JumpRamp[] = [];
  public readonly group = new THREE.Group();

  private readonly sampleCount = 360;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(maxAnisotropy: number) {
    // Sculpted 1.5km neighborhood loop with boulevard straights, sweeping turns & S-chicane
    const basePoints = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -140),
      new THREE.Vector3(45, 0, -265),
      new THREE.Vector3(165, 0, -320),
      new THREE.Vector3(295, 0, -270),
      new THREE.Vector3(345, 0, -155),
      new THREE.Vector3(285, 0, -45),
      new THREE.Vector3(325, 0, 80),
      new THREE.Vector3(260, 0, 195),
      new THREE.Vector3(135, 0, 225),
      new THREE.Vector3(25, 0, 165),
      new THREE.Vector3(-15, 0, 90),
    ];

    const rawCurve = new THREE.CatmullRomCurve3(basePoints, true, 'catmullrom', 0.45);
    const rawLen = rawCurve.getLength();
    const scale = 1500 / rawLen; // Exactly 1.5km (1500m) closed street loop
    const scaledPoints = basePoints.map((p) => p.clone().multiplyScalar(scale));

    this.curve = new THREE.CatmullRomCurve3(scaledPoints, true, 'catmullrom', 0.45);
    this.lengthMeters = Math.round(this.curve.getLength());

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const point = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
      this.samples.push({ t, point, tangent, right });
    }

    this.buildRoadRibbon(maxAnisotropy);
    this.buildSidewalksAndCurbs(maxAnisotropy);
    this.buildStartFinishArch();
    this.buildBoostPads();
    this.buildJumpRamps();
  }

  private createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Dark winter asphalt base
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grain & frost patches
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 28 + Math.floor(Math.random() * 35);
      ctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 18})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Frosty snow edges on left and right shoulders
    const leftGrad = ctx.createLinearGradient(0, 0, 56, 0);
    leftGrad.addColorStop(0, 'rgba(232, 244, 255, 0.85)');
    leftGrad.addColorStop(0.6, 'rgba(200, 224, 248, 0.25)');
    leftGrad.addColorStop(1, 'rgba(200, 224, 248, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, 56, 512);

    const rightGrad = ctx.createLinearGradient(512, 0, 456, 0);
    rightGrad.addColorStop(0, 'rgba(232, 244, 255, 0.85)');
    rightGrad.addColorStop(0.6, 'rgba(200, 224, 248, 0.25)');
    rightGrad.addColorStop(1, 'rgba(200, 224, 248, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(456, 0, 56, 512);

    // Crisp outer lane lines
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.fillRect(44, 0, 6, 512);
    ctx.fillRect(462, 0, 6, 512);

    // Festive golden-amber dashed centerline
    ctx.fillStyle = '#fbbf24';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(252, y, 8, 34);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 125);
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 256, 256);

    // Brick / cobblestone joints with dusted snow
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.4)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const offset = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = offset; x < 256; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 32);
        ctx.stroke();
      }
    }

    // Soft snow drifts
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = `rgba(248, 252, 255, ${0.25 + Math.random() * 0.45})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 220);
    tex.anisotropy = maxAnisotropy;
    this.disposables.push(tex);
    return tex;
  }

  private buildRibbonGeometry(innerOffset: number, outerOffset: number, yHeight: number): THREE.BufferGeometry {
    const count = this.sampleCount;
    const positions = new Float32Array((count + 1) * 2 * 3);
    const normals = new Float32Array((count + 1) * 2 * 3);
    const uvs = new Float32Array((count + 1) * 2 * 2);
    const indices: number[] = [];

    for (let i = 0; i <= count; i++) {
      const s = this.samples[i % count];
      const v = i / count;

      const pL = s.point.clone().addScaledVector(s.right, innerOffset);
      const pR = s.point.clone().addScaledVector(s.right, outerOffset);

      const base = i * 2;
      positions[base * 3] = pL.x;
      positions[base * 3 + 1] = yHeight;
      positions[base * 3 + 2] = pL.z;

      positions[(base + 1) * 3] = pR.x;
      positions[(base + 1) * 3 + 1] = yHeight;
      positions[(base + 1) * 3 + 2] = pR.z;

      normals[base * 3] = 0;
      normals[base * 3 + 1] = 1;
      normals[base * 3 + 2] = 0;
      normals[(base + 1) * 3] = 0;
      normals[(base + 1) * 3 + 1] = 1;
      normals[(base + 1) * 3 + 2] = 0;

      uvs[base * 2] = 0;
      uvs[base * 2 + 1] = v;
      uvs[(base + 1) * 2] = 1;
      uvs[(base + 1) * 2 + 1] = v;

      if (i < count) {
        const a = base;
        const b = base + 1;
        const c = base + 2;
        const d = base + 3;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    this.disposables.push(geo);
    return geo;
  }

  private buildRoadRibbon(maxAnisotropy: number): void {
    const half = this.roadWidth / 2;
    const roadGeo = this.buildRibbonGeometry(-half, half, 0.04);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.createRoadTexture(maxAnisotropy),
      roughness: 0.72,
      metalness: 0.08,
    });
    this.disposables.push(roadMat);

    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);
  }

  private buildSidewalksAndCurbs(maxAnisotropy: number): void {
    const half = this.roadWidth / 2;
    const outer = half + this.sidewalkWidth;
    const walkTex = this.createSidewalkTexture(maxAnisotropy);
    const walkMat = new THREE.MeshStandardMaterial({
      map: walkTex,
      roughness: 0.85,
      metalness: 0.02,
    });
    this.disposables.push(walkMat);

    const leftWalk = new THREE.Mesh(this.buildRibbonGeometry(-outer, -half, 0.07), walkMat);
    leftWalk.receiveShadow = true;
    const rightWalk = new THREE.Mesh(this.buildRibbonGeometry(half, outer, 0.07), walkMat);
    rightWalk.receiveShadow = true;
    this.group.add(leftWalk, rightWalk);

    // Candy-cane red & white curb trim markers along shoulders
    const curbGeo = new THREE.BoxGeometry(0.4, 0.14, 2.8);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    this.disposables.push(curbGeo, redMat, whiteMat);

    const curbCount = 180;
    const redCurbs = new THREE.InstancedMesh(curbGeo, redMat, curbCount);
    const whiteCurbs = new THREE.InstancedMesh(curbGeo, whiteMat, curbCount);
    const dummy = new THREE.Object3D();

    let rIdx = 0;
    let wIdx = 0;
    for (let i = 0; i < curbCount; i++) {
      const s = this.samples[Math.floor((i / curbCount) * this.sampleCount)];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      for (const side of [-1, 1]) {
        dummy.position.copy(s.point).addScaledVector(s.right, side * (half + 0.15));
        dummy.position.y = 0.08;
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        if ((i + (side > 0 ? 1 : 0)) % 2 === 0 && rIdx < curbCount) {
          redCurbs.setMatrixAt(rIdx++, dummy.matrix);
        } else if (wIdx < curbCount) {
          whiteCurbs.setMatrixAt(wIdx++, dummy.matrix);
        }
      }
    }
    redCurbs.count = rIdx;
    whiteCurbs.count = wIdx;
    redCurbs.instanceMatrix.needsUpdate = true;
    whiteCurbs.instanceMatrix.needsUpdate = true;
    redCurbs.computeBoundingSphere();
    whiteCurbs.computeBoundingSphere();
    this.group.add(redCurbs, whiteCurbs);
  }

  private buildStartFinishArch(): void {
    const s = this.samples[0];
    const archGroup = new THREE.Group();
    archGroup.position.copy(s.point);
    archGroup.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.55, 8.2, 16);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.2 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
    const bannerGeo = new THREE.BoxGeometry(this.roadWidth + 2.4, 1.8, 0.7);

    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 512;
    bannerCanvas.height = 96;
    const ctx = bannerCanvas.getContext('2d')!;
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillRect(0, 86, 512, 10);
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SANTA RUSH  •  FINISH', 256, 48);

    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissive: 0x331100,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });

    const leftPillar = new THREE.Mesh(pillarGeo, redMat);
    leftPillar.position.set(-this.roadWidth / 2 - 0.8, 4.1, 0);
    leftPillar.castShadow = true;

    const rightPillar = new THREE.Mesh(pillarGeo, redMat);
    rightPillar.position.set(this.roadWidth / 2 + 0.8, 4.1, 0);
    rightPillar.castShadow = true;

    const capGeo = new THREE.SphereGeometry(0.7, 16, 16);
    const capL = new THREE.Mesh(capGeo, goldMat);
    capL.position.set(-this.roadWidth / 2 - 0.8, 8.3, 0);
    const capR = new THREE.Mesh(capGeo, goldMat);
    capR.position.set(this.roadWidth / 2 + 0.8, 8.3, 0);

    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 7.2, 0);

    // Checkered snow start strip on road
    const stripGeo = new THREE.PlaneGeometry(this.roadWidth - 0.8, 2.2);
    const stripCanvas = document.createElement('canvas');
    stripCanvas.width = 256;
    stripCanvas.height = 64;
    const sCtx = stripCanvas.getContext('2d')!;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 16; x++) {
        sCtx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#dc2626';
        sCtx.fillRect(x * 16, y * 32, 16, 32);
      }
    }
    const stripTex = new THREE.CanvasTexture(stripCanvas);
    stripTex.colorSpace = THREE.SRGBColorSpace;
    const stripMat = new THREE.MeshStandardMaterial({
      map: stripTex,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 0.06;

    archGroup.add(leftPillar, rightPillar, capL, capR, banner, strip);
    this.group.add(archGroup);
    this.disposables.push(pillarGeo, redMat, goldMat, bannerGeo, bannerTex, bannerMat, capGeo, stripGeo, stripTex, stripMat);
  }

  private buildBoostPads(): void {
    const padTs = [0.08, 0.24, 0.42, 0.58, 0.74, 0.90];
    const padGeo = new THREE.BoxGeometry(3.4, 0.08, 6.2);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
    });
    const stripeGeo = new THREE.BoxGeometry(2.6, 0.1, 1.1);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.disposables.push(padGeo, padMat, stripeGeo, stripeMat);

    padTs.forEach((t, idx) => {
      const s = this.getSampleAtT(t);
      const laneOffset = idx % 2 === 0 ? -2.6 : 2.6;
      const pos = s.point.clone().addScaledVector(s.right, laneOffset);
      pos.y = 0.07;

      const padGroup = new THREE.Group();
      padGroup.position.copy(pos);
      padGroup.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

      const base = new THREE.Mesh(padGeo, padMat);
      padGroup.add(base);
      for (const zOff of [-1.8, 0, 1.8]) {
        const chevron = new THREE.Mesh(stripeGeo, stripeMat);
        chevron.position.set(0, 0.02, zOff);
        padGroup.add(chevron);
      }

      this.group.add(padGroup);
      this.boostPads.push({
        position: pos.clone(),
        tangent: s.tangent.clone(),
        t,
        radius: 3.4,
      });
    });
  }

  private buildJumpRamps(): void {
    const rampTs = [0.16, 0.50, 0.82];
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(7.5, 0);
    rampShape.lineTo(7.5, 1.75);
    rampShape.closePath();

    const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: 4.8,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      bevelSegments: 2,
    });
    rampGeo.center();
    rampGeo.rotateY(-Math.PI / 2);

    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.15,
      emissive: 0x78350f,
      emissiveIntensity: 0.25,
    });
    this.disposables.push(rampGeo, rampMat);

    rampTs.forEach((t, idx) => {
      const s = this.getSampleAtT(t);
      const laneOffset = idx % 2 === 0 ? 2.4 : -2.4;
      const pos = s.point.clone().addScaledVector(s.right, laneOffset);
      pos.y = 0.85;

      const rampMesh = new THREE.Mesh(rampGeo, rampMat);
      rampMesh.position.copy(pos);
      rampMesh.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      this.group.add(rampMesh);

      this.ramps.push({
        position: pos.clone(),
        tangent: s.tangent.clone(),
        t,
        width: 4.8,
        length: 7.5,
        height: 1.75,
      });
    });
  }

  public getSampleAtT(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.sampleCount) % this.sampleCount;
    return this.samples[idx];
  }

  public getClosestSample(x: number, z: number): { sample: TrackSample; distSq: number; lateralOffset: number } {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.sampleCount; i++) {
      const p = this.samples[i].point;
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    const sample = this.samples[bestIdx];
    const dx = x - sample.point.x;
    const dz = z - sample.point.z;
    const lateralOffset = dx * sample.right.x + dz * sample.right.z;
    return { sample, distSq: bestDistSq, lateralOffset };
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
