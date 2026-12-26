import * as THREE from 'three';

/**
 * Rich procedural studio-neon environment map via PMREMGenerator.
 * Gives clearcoat spheres, chrome trims, and crystal orbs gleaming liquid-glass reflections.
 */
export function createCyberEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c1030);

  // Pure white overhead studio softbox for crisp glass highlights
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  topPanel.position.set(0, 12, -2);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Secondary front-top specular accent disc
  const keyDisc = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff8eb, side: THREE.DoubleSide }),
  );
  keyDisc.position.set(5, 9, 10);
  keyDisc.lookAt(0, 0, 0);
  envScene.add(keyDisc);

  // Saturated electric-cyan left rim strip
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 6.5),
    new THREE.MeshBasicMaterial({ color: 0x00f5ff, side: THREE.DoubleSide }),
  );
  leftPanel.position.set(-14, 1.5, 0);
  leftPanel.rotation.y = Math.PI / 2;
  envScene.add(leftPanel);

  // Vibrant neon-magenta right rim strip
  const rightPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 6.5),
    new THREE.MeshBasicMaterial({ color: 0xff2ec4, side: THREE.DoubleSide }),
  );
  rightPanel.position.set(14, 1.5, 0);
  rightPanel.rotation.y = -Math.PI / 2;
  envScene.add(rightPanel);

  // Warm golden-peach horizon bounce band
  const frontPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 4.5),
    new THREE.MeshBasicMaterial({ color: 0xffc857, side: THREE.DoubleSide }),
  );
  frontPanel.position.set(0, 2.2, -16);
  envScene.add(frontPanel);

  // Soft violet back bounce
  const backPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 6),
    new THREE.MeshBasicMaterial({ color: 0x7b52ff, side: THREE.DoubleSide }),
  );
  backPanel.position.set(0, -1, 15);
  backPanel.rotation.y = Math.PI;
  envScene.add(backPanel);

  const rt = pmrem.fromScene(envScene, 0.03);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}
