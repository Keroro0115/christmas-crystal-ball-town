
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass';
import { EngineStatus, PerformanceStats } from '../types';
import { HandData, GestureType } from './HandTrackingService';

export class ThreeManager {
  private container: HTMLElement;
  public renderer: THREE.WebGLRenderer | null = null;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private controls: OrbitControls | null = null;
  private animationId: number | null = null;
  
  private onStatusChange: (status: EngineStatus, error?: string) => void;
  private onStatsUpdate: (stats: PerformanceStats) => void;

  private frameCount: number = 0;
  private lastTime: number = performance.now();

  // Scene Elements
  private snowLayers: THREE.Points[] = [];
  private skatersGroup: THREE.Group = new THREE.Group();
  private townGroup: THREE.Group = new THREE.Group();
  private globeGroup: THREE.Group = new THREE.Group();
  private magicDustGroup: THREE.Group = new THREE.Group();
  private smokeParticles: THREE.Group = new THREE.Group();
  
  // Background Layers
  private backgroundGroup: THREE.Group = new THREE.Group();
  private forestLayer1: THREE.Group = new THREE.Group();
  private forestLayer2: THREE.Group = new THREE.Group();
  private auroraMesh: THREE.Mesh | null = null;
  private stars: THREE.Points | null = null;
  
  private globeRadius: number = 4;
  
  // Interaction State
  private handCursor: THREE.Group = new THREE.Group();
  private raycaster: THREE.Raycaster = new THREE.Raycaster();
  private lastInputPos: THREE.Vector2 = new THREE.Vector2();
  
  // Rotation & Physics
  private rotationVelocity: number = 0;
  private friction: number = 0.985;
  private targetZoom: number = 12;
  
  // Interaction Logic
  private dwellTarget: THREE.Object3D | null = null;
  private dwellStartTime: number = 0;

  // Gesture Path Tracking
  private pathHistory: THREE.Vector2[] = [];
  private onNoteRecognized: () => void = () => {};

  constructor(
    container: HTMLElement, 
    onStatusChange: (status: EngineStatus, error?: string) => void,
    onStatsUpdate: (stats: PerformanceStats) => void,
    onNoteRecognized?: () => void
  ) {
    this.container = container;
    this.onStatusChange = onStatusChange;
    this.onStatsUpdate = onStatsUpdate;
    if (onNoteRecognized) this.onNoteRecognized = onNoteRecognized;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x01040a);
    this.scene.fog = new THREE.FogExp2(0x01040a, 0.015);

    const aspect = container.clientWidth / container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 1000);
    this.camera.position.set(0, 6, 12);
    this.camera.lookAt(0, 0, 0);

    this.setupHandCursor();
    this.scene.add(this.smokeParticles);
    this.scene.add(this.magicDustGroup);

    this.initRenderer();
    this.setupPostProcessing();
    this.setupLights();
    this.setupChristmasScene();
    this.setupBackgroundLayers();
  }

  private setupHandCursor() {
    const tipGeom = new THREE.SphereGeometry(0.06, 16, 16);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    this.handCursor.add(tip);

    const haloSprite = this.createLightSprite(0xffaa00, 1.0, 1.8, true);
    haloSprite.name = 'CursorHalo';
    this.handCursor.add(haloSprite);

    this.handCursor.visible = true; 
    this.scene.add(this.handCursor);
  }

  private createLightSprite(color: number, opacity: number, size: number, isBlurred: boolean = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    
    if (isBlurred) {
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(0.2, `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, 0.7)`);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      gradient.addColorStop(0, 'white');
      gradient.addColorStop(0.1, 'rgba(255,255,255,0.8)');
      gradient.addColorStop(0.4, 'transparent');
    }
    
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity, blending: THREE.AdditiveBlending });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(size, size, 1);
    return sprite;
  }

  private initRenderer() {
    try {
      this.renderer = new THREE.WebGLRenderer({ 
        antialias: true,
        powerPreference: 'high-performance',
        alpha: true
      });
      this.renderer.setPixelRatio(window.devicePixelRatio);
      this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ReinhardToneMapping;
      this.container.appendChild(this.renderer.domElement);
      this.onStatusChange(EngineStatus.RUNNING);
    } catch (err: any) {
      this.onStatusChange(EngineStatus.ERROR, err.message);
    }
  }

  private setupPostProcessing() {
    if (!this.renderer) return;
    const renderScene = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.container.clientWidth, this.container.clientHeight),
      1.2, 0.4, 0.9
    );
    const outputPass = new OutputPass();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderScene);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);
  }

  private setupLights() {
    this.scene.add(new THREE.AmbientLight(0x222244, 0.5));
    const mainLight = new THREE.DirectionalLight(0xFFD700, 1.2);
    mainLight.position.set(10, 20, 10);
    mainLight.castShadow = true;
    this.scene.add(mainLight);
    
    const rimLight = new THREE.PointLight(0x4FC3F7, 0.8, 30);
    rimLight.position.set(-10, 10, -10);
    this.scene.add(rimLight);
  }

  private setupBackgroundLayers() {
    this.scene.add(this.backgroundGroup);
    
    // 1. Starfield (Farthest)
    const starCount = 1500;
    const starGeometry = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const r = 200 + Math.random() * 300;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);
      starSizes[i] = Math.random();
    }
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeometry.setAttribute('size', new THREE.BufferAttribute(starSizes, 1));
    this.stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending
    }));
    this.backgroundGroup.add(this.stars);

    // 2. Aurora (Shader Layer)
    const auroraGeom = new THREE.CylinderGeometry(150, 150, 100, 32, 1, true);
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color1: { value: new THREE.Color(0x00ffaa) },
        color2: { value: new THREE.Color(0xaa00ff) }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float time;
        uniform vec3 color1;
        uniform vec3 color2;
        void main() {
          float noise = sin(vUv.x * 20.0 + time * 1.5) * 0.5 + 0.5;
          float fade = smoothstep(0.0, 0.4, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y));
          vec3 color = mix(color1, color2, noise);
          gl_FragColor = vec4(color, fade * 0.3);
        }
      `,
      transparent: true,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.auroraMesh = new THREE.Mesh(auroraGeom, auroraMat);
    this.auroraMesh.position.y = 20;
    this.backgroundGroup.add(this.auroraMesh);

    // 3. Silhouette Forest (Middle Layers)
    this.createSilhouetteForest(this.forestLayer1, 100, 0x050a1a, 0.1);
    this.createSilhouetteForest(this.forestLayer2, 140, 0x02040d, 0.05);
    this.backgroundGroup.add(this.forestLayer1);
    this.backgroundGroup.add(this.forestLayer2);
  }

  private createSilhouetteForest(group: THREE.Group, radius: number, color: number, opacity: number) {
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2;
      const height = 15 + Math.random() * 25;
      const width = 8 + Math.random() * 12;
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(width, height, 4),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
      );
      tree.position.set(Math.cos(angle) * radius, height / 2 - 20, Math.sin(angle) * radius);
      tree.rotation.y = Math.random() * Math.PI;
      group.add(tree);
    }
  }

  private setupChristmasScene() {
    this.scene.add(this.globeGroup);
    
    // Procedural Env Map for Reflection
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer!);
    pmremGenerator.compileEquirectangularShader();
    
    // Improved Globe Material
    const globeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.1,
      roughness: 0.02,
      transmission: 0.99,
      thickness: 1.0,
      ior: 1.5,
      transparent: true,
      side: THREE.FrontSide,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(this.globeRadius, 64, 64), globeMat);
    this.globeGroup.add(globe);

    // Carved Pedestal
    const pedestalGroup = new THREE.Group();
    const baseColors = [0x2a1a10, 0x1a0f0a];
    [1.05, 1.02, 1.0].forEach((scale, i) => {
      const part = new THREE.Mesh(
        new THREE.CylinderGeometry(this.globeRadius * scale, this.globeRadius * (scale + 0.05), 0.5, 32),
        new THREE.MeshStandardMaterial({ color: baseColors[i % 2], roughness: 0.5, metalness: 0.2 })
      );
      part.position.y = -this.globeRadius - (i * 0.5);
      pedestalGroup.add(part);
    });
    this.globeGroup.add(pedestalGroup);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(this.globeRadius * 0.98, 32),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 1, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.55;
    ground.receiveShadow = true;
    this.globeGroup.add(ground);

    this.createTown();
    this.createDecorations();
    this.createMultiLayerSnow();
    this.createSkaters();
  }

  private createTown() {
    const houseColors = [0x991b1b, 0x166534, 0x1e40af, 0xd97706, 0x475569, 0x6d28d9];
    const notes = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const dist = 1.9 + Math.random() * 1.2;
      const house = new THREE.Group();
      house.name = `House_${i}`;
      house.userData = { note: notes[i], active: false };

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 1, 0.8), 
        new THREE.MeshStandardMaterial({ color: houseColors[i] })
      );
      body.position.y = 0.5;
      body.castShadow = true;
      house.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.8, 4), new THREE.MeshStandardMaterial({ color: 0x18181b }));
      roof.position.y = 1.4;
      roof.rotation.y = Math.PI / 4;
      house.add(roof);

      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      snowCap.position.y = 1.6;
      snowCap.rotation.y = Math.PI / 4;
      house.add(snowCap);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.15), new THREE.MeshStandardMaterial({ color: 0x111111 }));
      chimney.position.set(0.25, 1.4, 0);
      house.add(chimney);

      for (let j = 0; j < 2; j++) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(0.22, 0.22),
          new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x000000 })
        );
        win.name = `Window_${j}`;
        win.position.set((j === 0 ? -0.2 : 0.2), 0.6, 0.41);
        house.add(win);
      }

      const light = new THREE.PointLight(0xffcc33, 0, 5);
      light.name = 'HouseLight';
      house.add(light);

      house.position.set(Math.cos(angle) * dist, -0.1, Math.sin(angle) * dist);
      house.rotation.y = Math.random() * Math.PI;
      this.townGroup.add(house);
    }
    this.globeGroup.add(this.townGroup);
  }

  private createDecorations() {
    const tree = new THREE.Group();
    [0.9, 0.6, 0.35].forEach((size, idx) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(size, 1.1, 12),
        new THREE.MeshStandardMaterial({ color: 0x064e3b })
      );
      cone.position.y = idx * 0.7;
      cone.castShadow = true;
      tree.add(cone);
    });
    
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.15, 0),
      new THREE.MeshStandardMaterial({ color: 0xffdd44, emissive: 0xffaa00, emissiveIntensity: 3 })
    );
    star.position.y = 2.4;
    star.name = 'TreeStar';
    tree.add(star);
    
    tree.position.set(0, -0.1, 0);
    this.globeGroup.add(tree);
  }

  private createMultiLayerSnow() {
    const layers = [
      { count: 100, size: 0.25, speed: 0.007, opacity: 0.4 },
      { count: 300, size: 0.12, speed: 0.014, opacity: 0.9 },
      { count: 150, size: 0.08, speed: 0.024, opacity: 1.0 }
    ];

    layers.forEach((cfg) => {
      const geometry = new THREE.BufferGeometry();
      const pos = new Float32Array(cfg.count * 3);
      const vels = new Float32Array(cfg.count);
      
      for (let i = 0; i < cfg.count; i++) {
        let x, y, z;
        do {
          x = (Math.random() * 2 - 1) * this.globeRadius;
          y = (Math.random() * 2 - 1) * this.globeRadius;
          z = (Math.random() * 2 - 1) * this.globeRadius;
        } while (x*x + y*y + z*z > (this.globeRadius * 0.9)**2);

        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        vels[i] = cfg.speed * (0.8 + Math.random() * 0.4);
      }
      
      geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const textureCanvas = document.createElement('canvas');
      textureCanvas.width = 64; textureCanvas.height = 64;
      const ctx = textureCanvas.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.beginPath();
      ctx.arc(32, 32, 30, 0, Math.PI * 2);
      ctx.fill();

      const points = new THREE.Points(geometry, new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(textureCanvas),
        size: cfg.size,
        transparent: true,
        opacity: cfg.opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      }));
      points.userData = { vels };
      this.snowLayers.push(points);
      this.globeGroup.add(points);
    });
  }

  private createSkaters() {
    for (let i = 0; i < 2; i++) {
      const skater = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 4, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      skater.userData = { angle: i * Math.PI, speed: 0.012 };
      this.skatersGroup.add(skater);
    }
    this.globeGroup.add(this.skatersGroup);
  }

  public updateMousePointer(x: number, y: number, isClick: boolean = false) {
    this.lastInputPos.set(x, y);
    this.raycaster.setFromCamera(this.lastInputPos, this.camera);
    const vector = new THREE.Vector3(x, y, 0.5).unproject(this.camera);
    const dir = vector.sub(this.camera.position).normalize();
    this.handCursor.position.copy(this.camera.position).add(dir.multiplyScalar(8));

    const intersects = this.raycaster.intersectObjects(this.townGroup.children, true);
    if (intersects.length > 0) {
      let house: THREE.Object3D | null = intersects[0].object;
      while (house && !house.name.startsWith('House')) house = house.parent;
      if (house) {
        if (isClick) this.toggleHouseLight(house);
        else {
          if (this.dwellTarget !== house) { this.dwellTarget = house; this.dwellStartTime = Date.now(); }
          else if (Date.now() - this.dwellStartTime > 800) { this.toggleHouseLight(house); this.dwellTarget = null; }
        }
      }
    } else this.dwellTarget = null;

    const halo = this.handCursor.getObjectByName('CursorHalo') as THREE.Sprite;
    if (halo) {
      const targetScale = this.dwellTarget ? 1.0 : 1.8;
      halo.scale.lerp(new THREE.Vector3(targetScale, targetScale, 1), 0.2);
    }
  }

  public updateKeyboard(key: string) {
    const step = 0.08;
    switch(key.toLowerCase()) {
      case 'arrowleft': case 'a': this.rotationVelocity += step; break;
      case 'arrowright': case 'd': this.rotationVelocity -= step; break;
      case 'arrowup': case 'w': this.targetZoom = Math.max(4, this.targetZoom - 0.8); break;
      case 'arrowdown': case 's': this.targetZoom = Math.min(22, this.targetZoom + 0.8); break;
      case ' ': 
        this.rotationVelocity += 1.0; 
        this.townGroup.children.forEach(h => setTimeout(() => this.toggleHouseLight(h), Math.random() * 600));
        break;
    }
  }

  public updateScroll(delta: number) {
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + delta * 0.005, 4, 22);
  }

  public updateHandInteractions(data: HandData | null) {
    if (!data) return;
    this.updateMousePointer(data.ndc.x, data.ndc.y, data.gesture === GestureType.POINTING);
    if (data.gesture === GestureType.FIST) this.rotationVelocity += (data.ndc.x - (this.lastInputPos.x || 0)) * 0.7;
  }

  private toggleHouseLight(house: THREE.Object3D) {
    if (house.userData.active) return;
    const light = house.getObjectByName('HouseLight') as THREE.PointLight;
    house.userData.active = true;
    if (light) light.intensity = 4.0;
    house.traverse(child => {
      if (child.name.startsWith('Window') && child instanceof THREE.Mesh) {
        (child.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(0xffcc33);
        (child.material as THREE.MeshStandardMaterial).emissiveIntensity = 8;
      }
    });
    this.playCrystallineChime(house.userData.note);
    this.spawnSmoke(house.position);
    this.spawnMagicParticles(house.position);
  }

  private playCrystallineChime(freq: number) {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.8);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 1.8);
    } catch(e) {}
  }

  private spawnSmoke(pos: THREE.Vector3) {
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.5 }));
      s.position.copy(pos).add(new THREE.Vector3(0.25, 1.5, 0));
      s.userData = { vel: new THREE.Vector3((Math.random()-0.5)*0.02, 0.05+Math.random()*0.02, (Math.random()-0.5)*0.02), life: 1.0 };
      this.smokeParticles.add(s);
    }
  }

  private spawnMagicParticles(pos: THREE.Vector3) {
    for (let i = 0; i < 10; i++) {
      const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
      p.position.copy(pos).add(new THREE.Vector3(0, 1, 0));
      p.userData = { vel: new THREE.Vector3((Math.random()-0.5)*0.1, 0.1+Math.random()*0.05, (Math.random()-0.5)*0.1), life: 1.0 };
      this.magicDustGroup.add(p);
    }
  }

  public animate = () => {
    this.animationId = requestAnimationFrame(this.animate);
    const time = performance.now() * 0.001;

    this.globeGroup.rotation.y += this.rotationVelocity;
    
    // Background Parallax
    this.forestLayer1.rotation.y += this.rotationVelocity * 0.1;
    this.forestLayer2.rotation.y += this.rotationVelocity * 0.05;
    
    // Shader Uniforms
    if (this.auroraMesh) {
      (this.auroraMesh.material as THREE.ShaderMaterial).uniforms.time.value = time;
    }
    
    this.rotationVelocity *= this.friction;
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, this.targetZoom, 0.1);
    this.camera.lookAt(0, 0, 0);

    // Star Twinkle
    if (this.stars) {
      this.stars.rotation.y += 0.0001;
      const sizes = this.stars.geometry.attributes.size.array as Float32Array;
      for (let i = 0; i < sizes.length; i++) {
        sizes[i] = 0.5 + Math.sin(time * 2 + i) * 0.5;
      }
      this.stars.geometry.attributes.size.needsUpdate = true;
    }

    // Snow Update
    this.snowLayers.forEach((points) => {
      const posArr = points.geometry.attributes.position.array as Float32Array;
      const vels = points.userData.vels;
      for (let i = 0; i < vels.length; i++) {
        posArr[i * 3 + 1] -= vels[i];
        const swirl = Math.sin(posArr[i*3+1]*2 + time) * this.rotationVelocity * 5.0;
        posArr[i*3] += swirl; posArr[i*3+2] += Math.cos(posArr[i*3+1]*2 + time) * this.rotationVelocity * 5.0;
        const dSq = posArr[i*3]**2 + posArr[i*3+1]**2 + posArr[i*3+2]**2;
        if (dSq > (this.globeRadius * 0.98)**2 || posArr[i*3+1] < -0.45) {
          const r = Math.random() * this.globeRadius * 0.85;
          const theta = Math.random() * Math.PI * 2;
          posArr[i*3] = r * Math.cos(theta); posArr[i*3+1] = this.globeRadius * 0.8; posArr[i*3+2] = r * Math.sin(theta);
        }
      }
      points.geometry.attributes.position.needsUpdate = true;
    });

    // Particle Cleanup
    [this.smokeParticles, this.magicDustGroup].forEach(grp => {
      grp.children.forEach(p => {
        const part = p as THREE.Mesh; part.position.add(part.userData.vel); part.userData.life -= 0.015;
        (part.material as any).opacity = Math.max(0, part.userData.life);
        if (part.userData.life <= 0) grp.remove(part);
      });
    });

    // Skaters
    this.skatersGroup.children.forEach(s => {
      const skater = s as THREE.Mesh; skater.userData.angle += skater.userData.speed;
      skater.position.set(Math.cos(skater.userData.angle)*1.2 - 1.5, -0.45, Math.sin(skater.userData.angle)*1.2 - 1.5);
    });

    this.composer?.render();
  };

  public handleResize() {
    if (!this.renderer || !this.composer || !this.container) return;
    this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.composer.setSize(this.container.clientWidth, this.container.clientHeight);
  }

  public dispose() {
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
