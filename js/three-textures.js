/* ==========================================================================
   SONANCE — ARC-01 | PROCEDURAL MICRO-TEXTURES & STUDIO PMREM LIGHTING
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  /**
   * Generates procedural PBR bump/roughness textures entirely in memory
   * (zero external network fetches, zero file:// CORS tainting).
   */
  function createProceduralTextures() {
    if (!global.THREE) return null;
    const THREE = global.THREE;

    // 1. Brushed Anodized Titanium Texture (Fine lathe micro-grooves)
    const metalCanvas = document.createElement('canvas');
    metalCanvas.width = 512;
    metalCanvas.height = 512;
    const mCtx = metalCanvas.getContext('2d');
    mCtx.fillStyle = '#808080';
    mCtx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y++) {
      const v = 115 + Math.floor(Math.random() * 28);
      mCtx.fillStyle = `rgb(${v},${v},${v})`;
      mCtx.fillRect(0, y, 512, 1);
    }
    for (let i = 0; i < 420; i++) {
      const y = Math.random() * 512;
      const alpha = 0.05 + Math.random() * 0.12;
      mCtx.strokeStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      mCtx.lineWidth = 0.7 + Math.random() * 1.1;
      mCtx.beginPath();
      mCtx.moveTo(0, y);
      mCtx.lineTo(512, y);
      mCtx.stroke();
    }

    const brushedMetalTex = new THREE.CanvasTexture(metalCanvas);
    brushedMetalTex.wrapS = THREE.RepeatWrapping;
    brushedMetalTex.wrapT = THREE.RepeatWrapping;
    brushedMetalTex.repeat.set(2, 2);

    // 2. Woven Stainless Acoustic Micro-Grille Texture (Matches studio photo)
    const meshCanvas = document.createElement('canvas');
    meshCanvas.width = 512;
    meshCanvas.height = 512;
    const gCtx = meshCanvas.getContext('2d');
    gCtx.fillStyle = '#18181A';
    gCtx.fillRect(0, 0, 512, 512);

    const step = 16;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        // Woven metallic wire highlight
        const grad = gCtx.createRadialGradient(
          x + step * 0.5,
          y + step * 0.5,
          1,
          x + step * 0.5,
          y + step * 0.5,
          step * 0.52
        );
        grad.addColorStop(0, '#101012');
        grad.addColorStop(0.55, '#2A2A2E');
        grad.addColorStop(0.82, '#C8C8CE');
        grad.addColorStop(1, '#75757A');
        gCtx.fillStyle = grad;
        gCtx.fillRect(x, y, step, step);
      }
    }

    const acousticMeshTex = new THREE.CanvasTexture(meshCanvas);
    acousticMeshTex.wrapS = THREE.RepeatWrapping;
    acousticMeshTex.wrapT = THREE.RepeatWrapping;
    acousticMeshTex.repeat.set(6, 6);

    // 3. Full-Grain Italian Lambskin Bump Texture
    const leatherCanvas = document.createElement('canvas');
    leatherCanvas.width = 256;
    leatherCanvas.height = 256;
    const lCtx = leatherCanvas.getContext('2d');
    lCtx.fillStyle = '#7C7C7C';
    lCtx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 3600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 0.8 + Math.random() * 2.1;
      const shade = 105 + Math.floor(Math.random() * 48);
      lCtx.fillStyle = `rgba(${shade},${shade},${shade},0.38)`;
      lCtx.beginPath();
      lCtx.arc(x, y, r, 0, Math.PI * 2);
      lCtx.fill();
    }

    const leatherBumpTex = new THREE.CanvasTexture(leatherCanvas);
    leatherBumpTex.wrapS = THREE.RepeatWrapping;
    leatherBumpTex.wrapT = THREE.RepeatWrapping;
    leatherBumpTex.repeat.set(5, 5);

    return {
      brushedMetal: brushedMetalTex,
      acousticMesh: acousticMeshTex,
      leatherBump: leatherBumpTex
    };
  }

  /**
   * Creates a high-contrast photographic studio softbox environment map via PMREMGenerator
   * so brushed titanium, anodized chamfers, and beryllium domes reflect realistic studio strips.
   */
  function createStudioEnvironment(renderer) {
    const THREE = global.THREE;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x09090b);

    // Key Softbox (Warm Chalk Top-Right)
    const keyBox = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 9),
      new THREE.MeshBasicMaterial({ color: 0xfff8ee, side: THREE.DoubleSide })
    );
    keyBox.position.set(8, 7, 8);
    keyBox.lookAt(0, 0, 0);
    envScene.add(keyBox);

    // Rim Strip Softbox (Crisp Studio Cool Left-Back)
    const rimStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(4.5, 16),
      new THREE.MeshBasicMaterial({ color: 0xdce6f7, side: THREE.DoubleSide })
    );
    rimStrip.position.set(-10, 4, -6);
    rimStrip.lookAt(0, 0, 0);
    envScene.add(rimStrip);

    // Overhead Hairline Strip
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 12, 0);
    topStrip.lookAt(0, 0, 0);
    envScene.add(topStrip);

    // Warm Architectural Bounce (Bottom-Right)
    const warmBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 6),
      new THREE.MeshBasicMaterial({ color: 0x5c3424, side: THREE.DoubleSide })
    );
    warmBounce.position.set(6, -8, 4);
    warmBounce.lookAt(0, 0, 0);
    envScene.add(warmBounce);

    const envRT = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    return envRT.texture;
  }

  SONANCE.Textures = {
    createProceduralTextures,
    createStudioEnvironment
  };
})(window);

