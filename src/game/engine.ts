import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { createSleighKart, SleighKartVisuals } from './kart';
import { ChristmasStreetTrack } from './track';
import {
  CameraMode,
  GamePhase,
  HudSnapshot,
  MinimapRacer,
  SLEIGH_THEMES,
  SleighTheme,
  TouchInputState,
} from './types';
import { ChristmasWorld, HouseTarget } from './world';

interface RacerState {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  visuals: SleighKartVisuals;
  pos: THREE.Vector3;
  velY: number;
  speed: number; // m/s
  heading: number; // radians, 0 = +Z
  driftAngle: number;
  isDrifting: boolean;
  driftDir: number;
  driftCharge: number;
  nitro: number;
  boostTimer: number;
  trackT: number;
  lastTrackT: number;
  lap: number;
  totalProgress: number; // lap + trackT
  distanceMeters: number;
  deliveredHouseIds: Set<number>;
  finished: boolean;
  finishTime: number | null;
  // AI fields
  aiBaseSpeed: number;
  aiLaneOffset: number;
  aiSkillThrowProb: number;
}

interface GiftProjectile {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  targetHouse: HouseTarget | null;
  progress: number;
  duration: number;
  active: boolean;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

const AI_ROSTER = [
  { id: 'ai-1', name: 'Turbo Claus', color: '#f97316', bodyHex: 0xf97316, trimHex: 0xfef08a, suitHex: 0xc2410c, speed: 37.5, lane: -3.2 },
  { id: 'ai-2', name: 'Drift Kringle', color: '#06b6d4', bodyHex: 0x06b6d4, trimHex: 0xf8fafc, suitHex: 0x0e7490, speed: 36.6, lane: 3.4 },
  { id: 'ai-3', name: 'Gingerbread Joe', color: '#a855f7', bodyHex: 0x9333ea, trimHex: 0xfde047, suitHex: 0x7e22ce, speed: 35.8, lane: -1.5 },
  { id: 'ai-4', name: 'Frostbite Nick', color: '#3b82f6', bodyHex: 0x2563eb, trimHex: 0xe2e8f0, suitHex: 0x1d4ed8, speed: 35.0, lane: 1.8 },
  { id: 'ai-5', name: 'Peppermint Pete', color: '#ec4899', bodyHex: 0xdb2777, trimHex: 0xfef2f2, suitHex: 0xbe185d, speed: 34.2, lane: -4.4 },
  { id: 'ai-6', name: 'Jingle Jack', color: '#10b981', bodyHex: 0x059669, trimHex: 0xfbbf24, suitHex: 0x047857, speed: 33.4, lane: 4.5 },
  { id: 'ai-7', name: 'Comet Carl', color: '#eab308', bodyHex: 0xca8a04, trimHex: 0xffffff, suitHex: 0x854d0e, speed: 32.5, lane: 0.4 },
];

// Reusable math scratch objects (zero GC in render loop)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _forwardVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _diffVec = new THREE.Vector3();

export class SantaRushEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly sound = new SoundEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private keyLight!: THREE.DirectionalLight;
  private track!: ChristmasStreetTrack;
  private world!: ChristmasWorld;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private hudThrottle = 0;

  private phase: GamePhase = 'menu';
  private cameraMode: CameraMode = 'chase';
  private currentTheme: SleighTheme = SLEIGH_THEMES[0];
  private countdownTimer = 3.2;
  private lastCountdownInt = 4;
  private timeRemaining = 300; // 5 minutes to Christmas morning!
  private elapsedTime = 0;
  private topSpeedKmh = 0;
  private driftScore = 0;
  private finishReason: 'completed' | 'timeout' | null = null;
  private eventBannerText: string | null = null;
  private eventBannerTimer = 0;
  private webglError: string | null = null;

  private racers: RacerState[] = [];
  private player!: RacerState;

  private keys = new Set<string>();
  private touchInput: TouchInputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    drift: false,
    boost: false,
  };

  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private readonly snowCount = 900;

  private projectiles: GiftProjectile[] = [];
  private particles: BurstParticle[] = [];
  private throwCooldown = 0;

  private readonly onResizeBound: () => void;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.onResizeBound = this.handleResize.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);

    this.initRendererAndScene();
    this.setupListeners();
    this.emitHud();
    this.startLoop();
  }

  private detectSoftwareWebGL(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareWebGL();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL rendering is unavailable in this browser.';
      return;
    }

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.webglError = 'Graphics context paused. Attempting recovery...';
      this.emitHud();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.webglError = null;
      this.emitHud();
    });

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x0b162c);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0x0b162c, 0.0024);

    // Environment reflection map via RoomEnvironment on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.25, 1100);

    // 3-point winter twilight lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.95);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffe4b5, 1.5);
    this.keyLight.position.set(60, 95, 40);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      const d = 55;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.near = 5;
      this.keyLight.shadow.camera.far = 220;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rimLight.position.set(-70, 50, -80);
    this.scene.add(rimLight);

    // Build 1.5km Christmas Street & 12 Decorated Houses
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.track = new ChristmasStreetTrack(maxAniso);
    this.scene.add(this.track.group);

    this.world = new ChristmasWorld(this.track, maxAniso);
    this.scene.add(this.world.group);

    this.buildSnowfall();
    this.buildParticlePools();
    this.spawnRacers();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildSnowfall(): void {
    this.snowPositions = new Float32Array(this.snowCount * 3);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 140;
      this.snowPositions[i * 3 + 1] = Math.random() * 45;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.42,
      transparent: true,
      opacity: 0.78,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  private buildParticlePools(): void {
    // Pool of 6 gift projectile groups
    const boxGeo = new THREE.BoxGeometry(0.7, 0.55, 0.7);
    const ribGeo = new THREE.BoxGeometry(0.74, 0.14, 0.74);
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.4 });

    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(boxGeo, boxMat);
      const r1 = new THREE.Mesh(ribGeo, ribMat);
      const r2 = new THREE.Mesh(ribGeo, ribMat);
      r2.rotation.y = Math.PI / 2;
      g.add(b, r1, r2);
      g.visible = false;
      this.scene.add(g);
      this.projectiles.push({
        mesh: g,
        startPos: new THREE.Vector3(),
        targetPos: new THREE.Vector3(),
        targetHouse: null,
        progress: 0,
        duration: 0.48,
        active: false,
      });
    }

    // Pool of 60 confetti / snow burst particles
    const pGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const colors = [0xfbbf24, 0xef4444, 0x22c55e, 0x38bdf8, 0xf8fafc];
    for (let i = 0; i < 60; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
      const m = new THREE.Mesh(pGeo, pMat);
      m.visible = false;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        active: false,
      });
    }
  }

  private spawnRacers(): void {
    // Dispose previous racers if switching theme
    for (const r of this.racers) {
      this.scene.remove(r.visuals.root);
      r.visuals.dispose();
    }
    this.racers = [];

    // 2x4 starting grid behind Start Archway (t from 0.985 to 0.996)
    const createOne = (
      id: string,
      name: string,
      color: string,
      palette: { bodyHex: number; trimHex: number; suitHex: number },
      isPlayer: boolean,
      gridIndex: number,
      aiSpeed: number,
      aiLane: number
    ): RacerState => {
      const row = Math.floor(gridIndex / 2);
      const col = gridIndex % 2;
      const startT = 0.996 - row * 0.0055;
      const sample = this.track.getSampleAtT(startT);
      const laneX = col === 0 ? -3.2 : 3.2;

      const pos = sample.point.clone().addScaledVector(sample.right, laneX);
      pos.y = 0;

      const visuals = createSleighKart(palette, isPlayer);
      visuals.root.position.copy(pos);
      const heading = Math.atan2(sample.tangent.x, sample.tangent.z);
      visuals.root.rotation.y = heading;
      this.scene.add(visuals.root);

      return {
        id,
        name,
        color,
        isPlayer,
        visuals,
        pos,
        velY: 0,
        speed: 0,
        heading,
        driftAngle: 0,
        isDrifting: false,
        driftDir: 0,
        driftCharge: 0,
        nitro: 100,
        boostTimer: 0,
        trackT: startT,
        lastTrackT: startT,
        lap: 0,
        totalProgress: startT - 1,
        distanceMeters: 0,
        deliveredHouseIds: new Set<number>(),
        finished: false,
        finishTime: null,
        aiBaseSpeed: aiSpeed,
        aiLaneOffset: aiLane,
        aiSkillThrowProb: 0.85,
      };
    };

    // Player starts P8 on grid for exciting overtakes!
    AI_ROSTER.forEach((ai, idx) => {
      const r = createOne(
        ai.id,
        ai.name,
        ai.color,
        { bodyHex: ai.bodyHex, trimHex: ai.trimHex, suitHex: ai.suitHex },
        false,
        idx,
        ai.speed,
        ai.lane
      );
      this.racers.push(r);
    });

    this.player = createOne(
      'player',
      'You (Dasher One)',
      this.currentTheme.bodyColor,
      {
        bodyHex: this.currentTheme.accentHex,
        trimHex: this.currentTheme.trimHex,
        suitHex: this.currentTheme.suitHex,
      },
      true,
      7,
      0,
      0
    );
    this.racers.push(this.player);

    // Position camera cleanly behind player initially
    this.snapCameraBehindPlayer();
  }

  private snapCameraBehindPlayer(): void {
    const dirX = Math.sin(this.player.heading);
    const dirZ = Math.cos(this.player.heading);
    this.camera.position.set(this.player.pos.x - dirX * 9.5, this.player.pos.y + 4.4, this.player.pos.z - dirZ * 9.5);
    this.camera.lookAt(this.player.pos.x + dirX * 8, this.player.pos.y + 1.5, this.player.pos.z + dirZ * 8);
  }

  private setupListeners(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (this.phase === 'racing') {
      if (code === 'KeyE' || code === 'KeyF') {
        this.throwGift();
      } else if (code === 'KeyR') {
        this.resetPlayerToRoad();
      } else if (code === 'KeyC') {
        this.cycleCameraMode();
      } else if (code === 'Escape' || code === 'KeyP') {
        this.togglePause();
      }
    } else if (this.phase === 'paused' && (code === 'Escape' || code === 'KeyP')) {
      this.togglePause();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  public setTheme(theme: SleighTheme): void {
    this.currentTheme = theme;
    if (this.phase === 'menu') {
      this.spawnRacers();
    }
  }

  public startRace(): void {
    this.sound.init();
    this.world.reset();
    this.spawnRacers();
    this.phase = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownInt = 4;
    this.timeRemaining = 300;
    this.elapsedTime = 0;
    this.topSpeedKmh = 0;
    this.driftScore = 0;
    this.finishReason = null;
    this.eventBannerText = 'Deliver all 12 gifts & cross the Finish Arch!';
    this.eventBannerTimer = 3.2;
    this.projectiles.forEach((p) => {
      p.active = false;
      p.mesh.visible = false;
    });
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'racing') {
      this.phase = 'paused';
      this.sound.updateDriving(0, false, false, false);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'racing';
      this.clock.getDelta();
      this.emitHud();
    }
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.world.reset();
    this.spawnRacers();
    this.sound.updateDriving(0, false, false, false);
    this.emitHud();
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'far', 'hood'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    return this.cameraMode;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    Object.assign(this.touchInput, partial);
  }

  public resetPlayerToRoad(): void {
    if (!this.player || this.phase !== 'racing') return;
    const closest = this.track.getClosestSample(this.player.pos.x, this.player.pos.z);
    this.player.pos.copy(closest.sample.point);
    this.player.pos.y = 0;
    this.player.velY = 0;
    this.player.speed = 10;
    this.player.heading = Math.atan2(closest.sample.tangent.x, closest.sample.tangent.z);
    this.player.driftAngle = 0;
    this.showBanner('Back on Christmas Street!');
  }

  private showBanner(text: string, duration = 2.2): void {
    this.eventBannerText = text;
    this.eventBannerTimer = duration;
  }

  private spawnBurst(pos: THREE.Vector3, count: number, upward = 8): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = 0.55 + Math.random() * 0.45;
        p.mesh.position.copy(pos);
        p.mesh.visible = true;
        p.mesh.scale.setScalar(1);
        p.vel.set((Math.random() - 0.5) * 14, upward * (0.5 + Math.random() * 0.8), (Math.random() - 0.5) * 14);
        spawned++;
      }
    }
  }

  public throwGift(): void {
    if (this.phase !== 'racing' || this.throwCooldown > 0) return;

    const target = this.findNearestUndeliveredHouse(this.player, 38);
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;

    this.throwCooldown = 0.28;
    this.sound.playGiftThrow();

    slot.active = true;
    slot.progress = 0;
    slot.duration = target ? 0.42 : 0.35;
    slot.startPos.set(this.player.pos.x, this.player.pos.y + 1.4, this.player.pos.z);
    slot.mesh.position.copy(slot.startPos);
    slot.mesh.visible = true;

    if (target) {
      slot.targetHouse = target;
      slot.targetPos.copy(target.porchPosition);
    } else {
      slot.targetHouse = null;
      const dirX = Math.sin(this.player.heading);
      const dirZ = Math.cos(this.player.heading);
      slot.targetPos.set(this.player.pos.x + dirX * 22, 0.4, this.player.pos.z + dirZ * 22);
    }
  }

  private findNearestUndeliveredHouse(racer: RacerState, maxDist: number): HouseTarget | null {
    let best: HouseTarget | null = null;
    let bestDistSq = maxDist * maxDist;
    for (let i = 0; i < this.world.houses.length; i++) {
      const h = this.world.houses[i];
      if (racer.deliveredHouseIds.has(h.id)) continue;
      const dx = h.dropPosition.x - racer.pos.x;
      const dz = h.dropPosition.z - racer.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = h;
      }
    }
    return best;
  }

  private completeDeliveryForPlayer(house: HouseTarget): void {
    if (this.player.deliveredHouseIds.has(house.id)) return;
    this.player.deliveredHouseIds.add(house.id);
    house.deliveredByIds.add(this.player.id);
    this.world.markHouseDeliveredByPlayer(house);
    this.player.nitro = Math.min(100, this.player.nitro + 18);
    this.driftScore += 250;
    this.sound.playGiftDelivered();
    this.spawnBurst(house.porchPosition, 18, 11);

    const remaining = this.world.houses.length - this.player.deliveredHouseIds.size;
    if (remaining === 0) {
      this.showBanner('ALL 12 GIFTS DELIVERED! Sprint through the Finish Arch!', 4.0);
    } else {
      this.showBanner(`Delivered to ${house.name}! (${this.player.deliveredHouseIds.size}/12)`, 2.0);
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.updateScene(dt, elapsed);
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed || !this.renderer) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateScene(dt: number, elapsed: number): void {
    if (!this.scene) return;

    this.world.update(elapsed, dt);
    this.updateSnowfall(dt);

    if (this.throwCooldown > 0) this.throwCooldown -= dt;
    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer -= dt;
      if (this.eventBannerTimer <= 0) this.eventBannerText = null;
    }

    if (this.phase === 'menu') {
      // Gentle showcase orbit around player sleigh-kart & decorated street
      const angle = elapsed * 0.28;
      this.camera.position.set(
        this.player.pos.x + Math.sin(angle) * 12,
        this.player.pos.y + 4.8,
        this.player.pos.z + Math.cos(angle) * 12
      );
      this.camera.lookAt(this.player.pos.x, this.player.pos.y + 1.4, this.player.pos.z + 4);
      this.sound.updateDriving(0, false, false, false);
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const ceil = Math.ceil(this.countdownTimer);
      if (ceil < this.lastCountdownInt && ceil >= 1) {
        this.lastCountdownInt = ceil;
        this.sound.playCountdown(false);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        this.sound.playCountdown(true);
        this.showBanner('GO! Deliver all 12 gifts fastest!', 2.5);
      }
      this.updateCamera(dt);
      this.hudThrottle += dt;
      if (this.hudThrottle >= 0.08) {
        this.hudThrottle = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'racing') {
      this.elapsedTime += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);

      this.updatePlayerPhysics(dt);
      this.updateAiRacers(dt);
      this.resolveKartCollisions();
      this.updateProjectiles(dt);
      this.updateParticles(dt);

      // Update directional key light centered near player for crisp shadows
      this.keyLight.position.set(this.player.pos.x + 55, 90, this.player.pos.z + 40);
      this.keyLight.target.position.copy(this.player.pos);

      const kmh = Math.abs(this.player.speed) * 3.6;
      if (kmh > this.topSpeedKmh) this.topSpeedKmh = kmh;

      this.sound.updateDriving(kmh, this.player.isDrifting, this.player.boostTimer > 0, true);

      // Time-out check (5 minutes reached)
      if (this.timeRemaining <= 0) {
        this.finishRace('timeout');
      }
    } else if (this.phase === 'finished') {
      // Gentle coasting after crossing finish
      this.player.speed = THREE.MathUtils.damp(this.player.speed, 0, 2.2, dt);
      this.updateRacerTransform(this.player, dt, 0);
      this.updateParticles(dt);
      this.sound.updateDriving(0, false, false, false);
    }

    this.updateCamera(dt);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.08) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  private updatePlayerPhysics(dt: number): void {
    const r = this.player;
    const accelIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchInput.forward ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchInput.backward ? 1 : 0);
    const steerIn = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchInput.left ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchInput.right ? 1 : 0);
    const driftHeld = this.keys.has('Space') || this.touchInput.drift;
    const boostHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.boost;

    // Nitro boost consumption
    if (boostHeld && r.nitro > 1 && r.speed > 5) {
      r.boostTimer = Math.max(r.boostTimer, 0.12);
      r.nitro = Math.max(0, r.nitro - 28 * dt);
    } else if (r.boostTimer <= 0) {
      r.nitro = Math.min(100, r.nitro + 3.5 * dt);
    }

    if (r.boostTimer > 0) r.boostTimer -= dt;
    const isBoosting = r.boostTimer > 0;

    // Surface drag check (road vs snow)
    const closest = this.track.getClosestSample(r.pos.x, r.pos.z);
    const offRoad = Math.abs(closest.lateralOffset) > this.track.roadWidth / 2 + 1.8;

    const maxForward = (isBoosting ? 54 : 40.5) * this.currentTheme.topSpeedBonus * (offRoad && !isBoosting ? 0.84 : 1.0);
    const maxReverse = -16;
    const accelForce = (isBoosting ? 46 : 27) * this.currentTheme.accelBonus;

    if (accelIn > 0) {
      r.speed += accelForce * dt;
    } else if (accelIn < 0) {
      if (r.speed > 2) r.speed -= 42 * dt; // braking
      else r.speed -= 18 * dt;
    } else {
      r.speed = THREE.MathUtils.damp(r.speed, 0, 1.8, dt);
    }
    r.speed = THREE.MathUtils.clamp(r.speed, maxReverse, maxForward);

    // Drift & Mini-Turbo mechanics
    if (driftHeld && Math.abs(r.speed) > 12 && Math.abs(steerIn) > 0) {
      if (!r.isDrifting) {
        r.isDrifting = true;
        r.driftDir = steerIn;
      }
      r.driftCharge = Math.min(1, r.driftCharge + dt * 0.65);
      this.driftScore += Math.round(dt * 120);
      r.driftAngle = THREE.MathUtils.damp(r.driftAngle, steerIn * 0.42, 8, dt);
    } else {
      if (r.isDrifting && r.driftCharge > 0.45) {
        r.boostTimer = Math.max(r.boostTimer, 0.85 * r.driftCharge);
        r.nitro = Math.min(100, r.nitro + 12);
        this.sound.playBoost();
        this.showBanner('Drift Mini-Turbo!', 1.2);
      }
      r.isDrifting = false;
      r.driftCharge = 0;
      r.driftAngle = THREE.MathUtils.damp(r.driftAngle, 0, 9, dt);
    }

    // Steering angular velocity
    const speedFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 14, 0.25, 1.0);
    const turnRate = (r.isDrifting ? 2.55 : 1.95) * speedFactor * (r.speed >= 0 ? 1 : -1);
    r.heading += steerIn * turnRate * dt;

    // Move along heading
    const moveAngle = r.heading - r.driftAngle * 0.35;
    _forwardVec.set(Math.sin(moveAngle), 0, Math.cos(moveAngle));
    r.pos.addScaledVector(_forwardVec, r.speed * dt);
    r.distanceMeters += Math.abs(r.speed) * dt;

    // Jump ramps + vertical gravity
    let groundY = 0;
    for (let i = 0; i < this.track.ramps.length; i++) {
      const ramp = this.track.ramps[i];
      const dx = r.pos.x - ramp.position.x;
      const dz = r.pos.z - ramp.position.z;
      const along = dx * ramp.tangent.x + dz * ramp.tangent.z;
      const across = Math.abs(dx * -ramp.tangent.z + dz * ramp.tangent.x);
      if (across < ramp.width * 0.6 && along > -ramp.length * 0.5 && along < ramp.length * 0.5) {
        const frac = (along + ramp.length * 0.5) / ramp.length;
        groundY = Math.max(groundY, frac * ramp.height);
        if (frac > 0.82 && r.velY < 2 && r.speed > 18) {
          r.velY = Math.min(13, r.speed * 0.26);
          this.sound.playBoost();
        }
      }
    }

    if (r.pos.y > groundY || r.velY > 0) {
      r.velY -= 26 * dt;
      r.pos.y += r.velY * dt;
      if (r.pos.y <= groundY) {
        r.pos.y = groundY;
        r.velY = 0;
      }
    } else {
      r.pos.y = groundY;
    }

    // Check Boost Pads
    for (let i = 0; i < this.track.boostPads.length; i++) {
      const pad = this.track.boostPads[i];
      const dx = r.pos.x - pad.position.x;
      const dz = r.pos.z - pad.position.z;
      if (dx * dx + dz * dz < pad.radius * pad.radius && r.pos.y < 1.2) {
        if (r.boostTimer < 0.7) {
          this.sound.playBoost();
          this.showBanner('Turbo Boost Pad!', 1.2);
        }
        r.boostTimer = Math.max(r.boostTimer, 1.15);
        r.speed = Math.max(r.speed, 48);
      }
    }

    // Check Smashables (Snowmen & Gift Crates)
    for (let i = 0; i < this.world.smashables.length; i++) {
      const prop = this.world.smashables[i];
      if (!prop.active) continue;
      const dx = r.pos.x - prop.position.x;
      const dz = r.pos.z - prop.position.z;
      if (dx * dx + dz * dz < 5.2) {
        prop.active = false;
        prop.mesh.visible = false;
        prop.respawnTimer = 14;
        this.sound.playSmash();
        this.spawnBurst(prop.position.clone().setY(1.2), 14, 9);
        if (prop.kind === 'crate') {
          r.nitro = Math.min(100, r.nitro + 30);
          this.driftScore += 100;
          this.showBanner('+30 Nitro Gift Crate!', 1.4);
        } else {
          r.nitro = Math.min(100, r.nitro + 12);
          this.driftScore += 75;
        }
      }
    }

    // Check Direct Drive-By Delivery into golden ring
    for (let i = 0; i < this.world.houses.length; i++) {
      const house = this.world.houses[i];
      if (r.deliveredHouseIds.has(house.id)) continue;
      const dx = r.pos.x - house.dropPosition.x;
      const dz = r.pos.z - house.dropPosition.z;
      if (dx * dx + dz * dz < 22) {
        this.completeDeliveryForPlayer(house);
      }
    }

    // Static House Colliders (soft elastic bounce)
    this.resolveStaticColliders(r);

    // Track Progress & Finish Arch Check
    this.updateTrackProgress(r, closest.sample.t);

    if (r.deliveredHouseIds.size === this.world.houses.length && r.lap >= 1 && r.trackT < 0.08 && !r.finished) {
      r.finished = true;
      r.finishTime = this.elapsedTime;
      this.finishRace('completed');
    }

    this.updateRacerTransform(r, dt, steerIn);
  }

  private updateAiRacers(dt: number): void {
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      if (r.isPlayer) continue;

      if (r.finished) {
        r.speed = THREE.MathUtils.damp(r.speed, 0, 2, dt);
        this.updateRacerTransform(r, dt, 0);
        continue;
      }

      // Spline look-ahead target
      const lookAheadT = (r.trackT + 0.025) % 1;
      const targetSample = this.track.getSampleAtT(lookAheadT);
      _camLookAt.copy(targetSample.point).addScaledVector(targetSample.right, r.aiLaneOffset);

      const dx = _camLookAt.x - r.pos.x;
      const dz = _camLookAt.z - r.pos.z;
      const desiredHeading = Math.atan2(dx, dz);

      let angleDiff = desiredHeading - r.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const steer = THREE.MathUtils.clamp(angleDiff * 2.2, -1, 1);
      r.heading += steer * 2.4 * dt;

      // Rubber-banding subtle pace + corner slowdown
      const cornerFactor = Math.abs(angleDiff) > 0.35 ? 0.85 : 1.0;
      const targetSpeed = r.aiBaseSpeed * cornerFactor * (r.boostTimer > 0 ? 1.25 : 1.0);
      r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 2.4, dt);
      if (r.boostTimer > 0) r.boostTimer -= dt;

      _forwardVec.set(Math.sin(r.heading), 0, Math.cos(r.heading));
      r.pos.addScaledVector(_forwardVec, r.speed * dt);
      r.distanceMeters += r.speed * dt;

      // AI Boost Pads
      for (let b = 0; b < this.track.boostPads.length; b++) {
        const pad = this.track.boostPads[b];
        if (r.pos.distanceToSquared(pad.position) < 10) {
          r.boostTimer = 0.85;
        }
      }

      // AI delivers to houses as they pass
      for (let h = 0; h < this.world.houses.length; h++) {
        const house = this.world.houses[h];
        if (r.deliveredHouseIds.has(house.id)) continue;
        const hdx = r.pos.x - house.dropPosition.x;
        const hdz = r.pos.z - house.dropPosition.z;
        if (hdx * hdx + hdz * hdz < 22 * 22) {
          r.deliveredHouseIds.add(house.id);
          house.deliveredByIds.add(r.id);
        }
      }

      const closest = this.track.getClosestSample(r.pos.x, r.pos.z);
      this.updateTrackProgress(r, closest.sample.t);

      if (r.deliveredHouseIds.size === this.world.houses.length && r.lap >= 1 && r.trackT < 0.08) {
        r.finished = true;
        r.finishTime = this.elapsedTime;
      }

      this.updateRacerTransform(r, dt, steer);
    }
  }

  private resolveStaticColliders(r: RacerState): void {
    for (let i = 0; i < this.world.colliders.length; i++) {
      const c = this.world.colliders[i];
      const dx = r.pos.x - c.x;
      const dz = r.pos.z - c.z;
      const minDist = c.radius + 1.5;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        r.pos.x = c.x + nx * minDist;
        r.pos.z = c.z + nz * minDist;
        r.speed *= 0.45;
      }
    }

    // Soft outer perimeter fence (keep inside 480m world radius)
    const cx = r.pos.x - 140;
    const cz = r.pos.z + 40;
    const radSq = cx * cx + cz * cz;
    if (radSq > 460 * 460) {
      const rad = Math.sqrt(radSq);
      r.pos.x = 140 + (cx / rad) * 460;
      r.pos.z = -40 + (cz / rad) * 460;
      r.speed *= 0.6;
    }
  }

  private resolveKartCollisions(): void {
    const minDist = 2.6;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        _diffVec.subVectors(a.pos, b.pos);
        _diffVec.y = 0;
        const dSq = _diffVec.lengthSq();
        if (dSq < minDistSq && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.5;
          _diffVec.divideScalar(d);
          a.pos.addScaledVector(_diffVec, overlap);
          b.pos.addScaledVector(_diffVec, -overlap);
          // Slight speed exchange
          const avg = (a.speed + b.speed) * 0.5;
          a.speed = THREE.MathUtils.lerp(a.speed, avg, 0.25);
          b.speed = THREE.MathUtils.lerp(b.speed, avg, 0.25);
        }
      }
    }
  }

  private updateTrackProgress(r: RacerState, newT: number): void {
    const prev = r.lastTrackT;
    // Detect wrap-around across start/finish t=0
    if (prev > 0.82 && newT < 0.18) {
      r.lap += 1;
    } else if (prev < 0.18 && newT > 0.82) {
      r.lap -= 1;
    }
    r.lastTrackT = newT;
    r.trackT = newT;
    r.totalProgress = r.lap + newT;
  }

  private updateRacerTransform(r: RacerState, dt: number, steer: number): void {
    const v = r.visuals;
    v.root.position.copy(r.pos);
    v.root.rotation.y = r.heading - r.driftAngle;

    // Spin wheels proportionally to speed
    const wheelSpin = r.speed * dt * 2.5;
    for (let w = 0; w < v.allWheels.length; w++) {
      v.allWheels[w].rotation.x += wheelSpin;
    }
    for (let fw = 0; fw < v.frontWheels.length; fw++) {
      v.frontWheels[fw].rotation.y = THREE.MathUtils.damp(v.frontWheels[fw].rotation.y, steer * 0.42, 12, dt);
    }

    // Body roll + Santa lean into turns
    const targetRoll = -steer * 0.09 * Math.min(1, Math.abs(r.speed) / 20);
    v.bodyGroup.rotation.z = THREE.MathUtils.damp(v.bodyGroup.rotation.z, targetRoll, 10, dt);
    v.driverGroup.rotation.z = THREE.MathUtils.damp(v.driverGroup.rotation.z, targetRoll * 1.8, 10, dt);

    // Exhaust boost flames
    const boosting = r.boostTimer > 0;
    v.flameLeft.visible = boosting;
    v.flameRight.visible = boosting;
    if (boosting) {
      const flicker = 0.85 + Math.random() * 0.45;
      v.flameLeft.scale.set(1, 1, flicker);
      v.flameRight.scale.set(1, 1, flicker);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        p.active = false;
        p.mesh.visible = false;
        if (p.targetHouse) {
          this.completeDeliveryForPlayer(p.targetHouse);
        } else {
          this.spawnBurst(p.targetPos, 8, 6);
        }
        continue;
      }
      const t = p.progress;
      p.mesh.position.lerpVectors(p.startPos, p.targetPos, t);
      // Juicy parabolic arc!
      p.mesh.position.y += Math.sin(t * Math.PI) * 5.2;
      p.mesh.rotation.x += dt * 10;
      p.mesh.rotation.y += dt * 12;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 6;
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(s);
    }
  }

  private updateSnowfall(dt: number): void {
    if (!this.snowPoints || !this.camera) return;
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    for (let i = 0; i < this.snowCount; i++) {
      const ix = i * 3;
      this.snowPositions[ix] += Math.sin(i + this.clock.elapsedTime) * 1.4 * dt;
      this.snowPositions[ix + 1] -= (5.5 + (i % 4)) * dt;
      if (this.snowPositions[ix + 1] < 0) {
        this.snowPositions[ix + 1] = 42;
        this.snowPositions[ix] = cx + (Math.random() - 0.5) * 140;
        this.snowPositions[ix + 2] = cz + (Math.random() - 0.5) * 140;
      }
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    const r = this.player;
    const heading = r.heading - r.driftAngle * 0.25;
    _forwardVec.set(Math.sin(heading), 0, Math.cos(heading));
    _rightVec.set(Math.cos(heading), 0, -Math.sin(heading));

    if (this.cameraMode === 'hood') {
      _camTargetPos.copy(r.pos).addScaledVector(_forwardVec, 0.7).add(new THREE.Vector3(0, 1.85, 0));
      _camLookAt.copy(r.pos).addScaledVector(_forwardVec, 24).add(new THREE.Vector3(0, 1.4, 0));
      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-18 * dt));
      this.camera.lookAt(_camLookAt);
    } else {
      const dist = this.cameraMode === 'far' ? 13.5 : 9.4;
      const height = this.cameraMode === 'far' ? 5.8 : 4.1;
      _camTargetPos.copy(r.pos).addScaledVector(_forwardVec, -dist);
      _camTargetPos.y += height;
      _camLookAt.copy(r.pos).addScaledVector(_forwardVec, 11);
      _camLookAt.y += 1.6;

      const dampFactor = 1 - Math.exp(-8.5 * dt);
      this.camera.position.lerp(_camTargetPos, dampFactor);
      this.camera.lookAt(_camLookAt);
    }

    // Dynamic FOV widening with speed/boost
    const targetFov = 62 + Math.min(18, (Math.abs(r.speed) / 52) * 14 + (r.boostTimer > 0 ? 5 : 0));
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private finishRace(reason: 'completed' | 'timeout'): void {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this.finishReason = reason;
    this.sound.playFinish();
    this.emitHud();
  }

  private computeStandings(): MinimapRacer[] {
    const list: MinimapRacer[] = this.racers.map((r) => {
      const progressScore = r.deliveredHouseIds.size * 100 + r.totalProgress;
      return {
        id: r.id,
        name: r.name,
        x: r.pos.x,
        z: r.pos.z,
        heading: r.heading,
        color: r.color,
        isPlayer: r.isPlayer,
        rank: 1,
        giftsDelivered: r.deliveredHouseIds.size,
        progressScore,
        finished: r.finished,
        finishTime: r.finishTime,
      };
    });

    list.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 999) - (b.finishTime ?? 999);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progressScore - a.progressScore;
    });

    list.forEach((item, idx) => {
      item.rank = idx + 1;
    });
    return list;
  }

  private emitHud(): void {
    if (!this.player) return;
    const standings = this.computeStandings();
    const playerStanding = standings.find((s) => s.isPlayer) ?? standings[0];
    const nearHouseObj = this.findNearestUndeliveredHouse(this.player, 38);

    const snapshot: HudSnapshot = {
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      timeRemaining: this.timeRemaining,
      elapsedTime: this.elapsedTime,
      speedKmh: Math.round(Math.abs(this.player.speed) * 3.6),
      topSpeedKmh: Math.round(this.topSpeedKmh),
      nitro: Math.round(this.player.nitro),
      isBoosting: this.player.boostTimer > 0,
      isDrifting: this.player.isDrifting,
      driftCharge: this.player.driftCharge,
      driftScore: this.driftScore,
      rank: playerStanding.rank,
      totalRacers: this.racers.length,
      giftsDelivered: this.player.deliveredHouseIds.size,
      totalHouses: this.world.houses.length,
      lap: Math.max(1, this.player.lap + 1),
      distanceMeters: Math.round(this.player.distanceMeters),
      trackLengthMeters: this.track.lengthMeters,
      nearHouse: nearHouseObj
        ? {
            id: nearHouseObj.id,
            name: nearHouseObj.name,
            distance: Math.round(this.player.pos.distanceTo(nearHouseObj.dropPosition)),
          }
        : null,
      lastEventText: this.eventBannerText,
      minimapRacers: standings,
      houses: this.world.houses.map((h) => ({
        id: h.id,
        name: h.name,
        side: h.side,
        deliveredByPlayer: h.deliveredByPlayer,
        deliveredByCount: h.deliveredByIds.size,
        worldX: h.housePosition.x,
        worldZ: h.housePosition.z,
        trackT: h.trackT,
      })),
      standings,
      finishReason: this.finishReason,
      webglError: this.webglError,
    };

    this.onHudUpdate(snapshot);
  }

  public getTrackMinimapPoints(): Array<{ x: number; z: number }> {
    return this.track.samples.filter((_, i) => i % 3 === 0).map((s) => ({ x: s.point.x, z: s.point.z }));
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);

    this.sound.dispose();
    this.racers.forEach((r) => r.visuals.dispose());
    this.track?.dispose();
    this.world?.dispose();
    this.envRT?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }
  }
}
