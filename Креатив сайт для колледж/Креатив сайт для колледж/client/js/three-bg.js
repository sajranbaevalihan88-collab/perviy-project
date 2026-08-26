/**
 * CreativeEdu — анимированный 3D-фон на Three.js.
 * Парящие геометрические фигуры и частицы.
 */

class ThreeBackground {
  constructor(containerId = 'three-bg') {
    this.container = document.getElementById(containerId);
    if (!this.container || typeof THREE === 'undefined') return;
    this.mouse = { x: 0, y: 0 };
    this.shapes = [];
    this.init();
  }

  init() {
    // Сцена
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.z = 30;

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.container.appendChild(this.renderer.domElement);

    // Освещение
    const ambient = new THREE.AmbientLight(0x6366f1, 0.3);
    this.scene.add(ambient);
    const point1 = new THREE.PointLight(0xa855f7, 0.8, 50);
    point1.position.set(10, 10, 10);
    this.scene.add(point1);
    const point2 = new THREE.PointLight(0xec4899, 0.6, 50);
    point2.position.set(-10, -10, 5);
    this.scene.add(point2);

    this.createShapes();
    this.createParticles();

    // Обработчики событий
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    this.animate();
  }

  createShapes() {
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x6366f1, metalness: 0.3, roughness: 0.4,
      transparent: true, opacity: 0.15, wireframe: false,
      side: THREE.DoubleSide,
    });

    const geometries = [
      new THREE.IcosahedronGeometry(2, 1),
      new THREE.OctahedronGeometry(1.5, 0),
      new THREE.TorusGeometry(1.5, 0.4, 16, 32),
      new THREE.TetrahedronGeometry(1.2, 0),
      new THREE.DodecahedronGeometry(1.3, 0),
      new THREE.TorusKnotGeometry(1, 0.3, 64, 8),
    ];

    for (let i = 0; i < 12; i++) {
      const geo = geometries[i % geometries.length];
      const mat = material.clone();
      const colors = [0x6366f1, 0xa855f7, 0xec4899, 0x3b82f6, 0x8b5cf6];
      mat.color.setHex(colors[i % colors.length]);
      mat.opacity = 0.08 + Math.random() * 0.1;
      
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 40,
        (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 20 - 5
      );
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      mesh.userData = {
        rotSpeed: { x: (Math.random() - 0.5) * 0.005, y: (Math.random() - 0.5) * 0.005, z: (Math.random() - 0.5) * 0.003 },
        floatSpeed: 0.0005 + Math.random() * 0.001,
        floatOffset: Math.random() * Math.PI * 2,
        initialY: mesh.position.y,
      };
      this.shapes.push(mesh);
      this.scene.add(mesh);
    }
  }

  createParticles() {
    const count = 200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      positions[i] = (Math.random() - 0.5) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0x6366f1, size: 0.08, transparent: true, opacity: 0.4, sizeAttenuation: true });
    this.particles = new THREE.Points(geo, mat);
    this.scene.add(this.particles);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const time = Date.now() * 0.001;

    // Вращение фигур
    this.shapes.forEach(mesh => {
      mesh.rotation.x += mesh.userData.rotSpeed.x;
      mesh.rotation.y += mesh.userData.rotSpeed.y;
      mesh.rotation.z += mesh.userData.rotSpeed.z;
      mesh.position.y = mesh.userData.initialY + Math.sin(time * mesh.userData.floatSpeed * 100 + mesh.userData.floatOffset) * 1.5;
    });

    // Вращение частиц
    if (this.particles) {
      this.particles.rotation.y += 0.0002;
      this.particles.rotation.x += 0.0001;
    }

    // Параллакс от движения мыши
    this.camera.position.x += (this.mouse.x * 3 - this.camera.position.x) * 0.02;
    this.camera.position.y += (this.mouse.y * 2 - this.camera.position.y) * 0.02;
    this.camera.lookAt(this.scene.position);

    this.renderer.render(this.scene, this.camera);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  destroy() {
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);
  }
}

window.ThreeBackground = ThreeBackground;


