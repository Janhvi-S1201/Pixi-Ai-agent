// Three.js scene setup
let camera, scene, renderer, starGroup, particles;

function initThreeScene() {
  const container = document.getElementById("three-container");
  
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050510, 0.002);
  
  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.z = 15;
  
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);
  
  // High quality metal material
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  
  const envMap = new THREE.DataTexture(new Uint8Array([255, 255, 255]), 1, 1, THREE.RGBFormat);
  
  const starMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 1.0,
      roughness: 0.1,
      envMapIntensity: 2.0,
  });

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);
  
  const pointLight1 = new THREE.PointLight(0x4488ff, 2, 50);
  pointLight1.position.set(5, 5, 5);
  scene.add(pointLight1);
  
  const pointLight2 = new THREE.PointLight(0xffffff, 1, 50);
  pointLight2.position.set(-5, -5, -5);
  scene.add(pointLight2);
  
  starGroup = new THREE.Group();
  
  // Creates a 4-pointed star from two stretched octahedrons
  function createStarMesh(scale) {
      const group = new THREE.Group();
      
      const geo = new THREE.OctahedronGeometry(1, 0);
      
      const vertical = new THREE.Mesh(geo, starMaterial);
      vertical.scale.set(0.15 * scale, 1.5 * scale, 0.15 * scale);
      
      const horizontal = new THREE.Mesh(geo, starMaterial);
      horizontal.scale.set(1.5 * scale, 0.15 * scale, 0.15 * scale);
      
      group.add(vertical);
      group.add(horizontal);
      return group;
  }
  
  const mainStar = createStarMesh(2);
  starGroup.add(mainStar);
  
  const smallStar = createStarMesh(0.8);
  smallStar.position.set(-1.2, -0.8, 0.2);
  starGroup.add(smallStar);
  
  // Position the logo in the background
  starGroup.position.set(0, 5, -5);
  scene.add(starGroup);
  
  // Particles for space effect
  const particleGeo = new THREE.BufferGeometry();
  const particleCount = 1000;
  const positions = new Float32Array(particleCount * 3);
  
  for(let i = 0; i < particleCount * 3; i++) {
      positions[i] = (Math.random() - 0.5) * 50;
  }
  
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  
  const particleMat = new THREE.PointsMaterial({
      color: 0x88ccff,
      size: 0.05,
      transparent: true,
      opacity: 0.8
  });
  
  particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);
  
  window.addEventListener('resize', onWindowResize);
  animate();
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  
  const time = Date.now() * 0.001;
  
  if (starGroup) {
      // Gentle floating and rotation
      starGroup.rotation.y = Math.sin(time * 0.5) * 0.5;
      starGroup.rotation.z = Math.cos(time * 0.3) * 0.1;
      starGroup.position.y = 5 + Math.sin(time) * 0.5;
  }
  
  if (particles) {
      particles.rotation.y = time * 0.05;
      particles.rotation.x = time * 0.02;
  }
  
  renderer.render(scene, camera);
}

document.addEventListener("DOMContentLoaded", initThreeScene);
