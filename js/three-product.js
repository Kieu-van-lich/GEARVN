/* ==========================================================================
   SONANCE — ARC-01 | PROCEDURAL 3D ARCHITECTURAL HEADPHONE & EXPLODED CAD
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  /**
   * Creates a shared set of PBR materials for an ARC-01 model instance,
   * enabling smooth real-time color/roughness interpolation when switching variants.
   */
  function createMaterialRig(textures, initialVariant) {
    const THREE = global.THREE;
    const pbr = initialVariant.pbr;

    const titanium = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pbr.metalColor),
      metalness: pbr.metalMetalness,
      roughness: pbr.metalRoughness,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0035,
      roughnessMap: textures.brushedMetal,
      clearcoat: 0.18,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide
    });

    const rodAlloy = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pbr.rodColor),
      metalness: 0.94,
      roughness: 0.2,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.002
    });

    const accentRing = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pbr.ringColor),
      metalness: pbr.ringMetalness,
      roughness: pbr.ringRoughness,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.0025,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide
    });

    const lambskin = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pbr.leatherColor),
      metalness: 0.04,
      roughness: 0.74,
      bumpMap: textures.leatherBump,
      bumpScale: 0.007,
      clearcoat: 0.08,
      clearcoatRoughness: 0.65,
      side: THREE.DoubleSide
    });

    const acousticGrille = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pbr.meshColor),
      metalness: 0.85,
      roughness: 0.36,
      bumpMap: textures.acousticMesh,
      bumpScale: 0.018,
      roughnessMap: textures.acousticMesh
    });

    const berylliumDome = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd8dce3),
      metalness: 0.98,
      roughness: 0.11,
      clearcoat: 0.6,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide
    });

    const copperCoil = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pbr.driverColor),
      metalness: 0.92,
      roughness: 0.24,
      bumpMap: textures.brushedMetal,
      bumpScale: 0.006
    });

    const darkChassis = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x17181b),
      metalness: 0.72,
      roughness: 0.44,
      side: THREE.DoubleSide
    });

    return {
      titanium,
      rodAlloy,
      accentRing,
      lambskin,
      acousticGrille,
      berylliumDome,
      copperCoil,
      darkChassis,
      // Target state for smooth per-frame lerp
      targets: {
        titaniumColor: new THREE.Color(pbr.metalColor),
        titaniumRoughness: pbr.metalRoughness,
        titaniumMetalness: pbr.metalMetalness,
        rodColor: new THREE.Color(pbr.rodColor),
        ringColor: new THREE.Color(pbr.ringColor),
        leatherColor: new THREE.Color(pbr.leatherColor),
        meshColor: new THREE.Color(pbr.meshColor),
        driverColor: new THREE.Color(pbr.driverColor)
      }
    };
  }

  function setMaterialRigTarget(rig, variant) {
    const pbr = variant.pbr;
    rig.targets.titaniumColor.setHex(pbr.metalColor);
    rig.targets.titaniumRoughness = pbr.metalRoughness;
    rig.targets.titaniumMetalness = pbr.metalMetalness;
    rig.targets.rodColor.setHex(pbr.rodColor);
    rig.targets.ringColor.setHex(pbr.ringColor);
    rig.targets.leatherColor.setHex(pbr.leatherColor);
    rig.targets.meshColor.setHex(pbr.meshColor);
    rig.targets.driverColor.setHex(pbr.driverColor);
  }

  function stepMaterialRigLerp(rig, alpha) {
    const t = rig.targets;
    rig.titanium.color.lerp(t.titaniumColor, alpha);
    rig.titanium.roughness += (t.titaniumRoughness - rig.titanium.roughness) * alpha;
    rig.titanium.metalness += (t.titaniumMetalness - rig.titanium.metalness) * alpha;

    rig.rodAlloy.color.lerp(t.rodColor, alpha);
    rig.accentRing.color.lerp(t.ringColor, alpha);
    rig.lambskin.color.lerp(t.leatherColor, alpha);
    rig.acousticGrille.color.lerp(t.meshColor, alpha);
    rig.copperCoil.color.lerp(t.driverColor, alpha);
  }

  /**
   * Builds one complete multi-layer ARC-01 earcup assembly along local Y-axis:
   * -Y faces inward toward listener's ear; +Y faces outward.
   * Returns both the root Group and individual sub-layer groups for exploded CAD animation.
   */
  function buildEarcupAssembly(rig, options) {
    const THREE = global.THREE;
    const opts = options || {};
    const root = new THREE.Group();

    // ------------------------------------------------------------------
    // LAYER 1: Plush Full-Grain Lambskin Memory Cushion (-Y side)
    // ------------------------------------------------------------------
    const cushionGroup = new THREE.Group();
    const cushionPts = [
      new THREE.Vector2(0.89, -0.02),
      new THREE.Vector2(0.955, -0.06),
      new THREE.Vector2(0.98, -0.17),
      new THREE.Vector2(0.955, -0.31),
      new THREE.Vector2(0.87, -0.41),
      new THREE.Vector2(0.73, -0.445),
      new THREE.Vector2(0.58, -0.41),
      new THREE.Vector2(0.50, -0.28),
      new THREE.Vector2(0.50, -0.05),
      new THREE.Vector2(0.89, -0.02)
    ];
    const cushionGeo = new THREE.LatheGeometry(cushionPts, 72);
    const cushionMesh = new THREE.Mesh(cushionGeo, rig.lambskin);
    cushionGroup.add(cushionMesh);

    // Subtle stitched leather lip seam
    const seamMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.915, 0.012, 12, 64),
      rig.darkChassis
    );
    seamMesh.rotation.x = Math.PI / 2;
    seamMesh.position.y = -0.03;
    cushionGroup.add(seamMesh);
    root.add(cushionGroup);

    // ------------------------------------------------------------------
    // LAYER 2: Acoustic Damping Baffle & Vented Bayonet Plate
    // ------------------------------------------------------------------
    const baffleGroup = new THREE.Group();
    const bafflePlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 0.88, 0.035, 64),
      rig.darkChassis
    );
    bafflePlate.position.y = -0.015;
    baffleGroup.add(bafflePlate);

    const innerMeshDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 0.04, 48),
      rig.acousticGrille
    );
    innerMeshDisc.position.y = -0.018;
    baffleGroup.add(innerMeshDisc);

    // Radial acoustic vents around baffle perimeter
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.038, 0.045, 16),
        rig.rodAlloy
      );
      vent.position.set(Math.cos(angle) * 0.71, -0.015, Math.sin(angle) * 0.71);
      baffleGroup.add(vent);
    }
    root.add(baffleGroup);

    // ------------------------------------------------------------------
    // LAYER 3: 50mm Pure Beryllium Dome Transducer & Copper Voice Coil
    // ------------------------------------------------------------------
    const driverGroup = new THREE.Group();

    // Specular Beryllium Dome Diaphragm
    const domeGeo = new THREE.SphereGeometry(0.36, 48, 24, 0, Math.PI * 2, 0, 0.65);
    const domeMesh = new THREE.Mesh(domeGeo, rig.berylliumDome);
    domeMesh.scale.set(1, 0.55, 1);
    domeMesh.rotation.x = Math.PI; // Face dome toward ear (-Y) & visible cleanly
    domeMesh.position.y = 0.09;
    driverGroup.add(domeMesh);

    // Upper Dome Counter-Cap (so dome gleams from both sides in exploded view)
    const domeCapBack = new THREE.Mesh(domeGeo, rig.berylliumDome);
    domeCapBack.scale.set(0.95, 0.45, 0.95);
    domeCapBack.position.y = 0.04;
    driverGroup.add(domeCapBack);

    // Acoustic Ribbed Surround Suspension
    const surround = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.045, 20, 64),
      rig.darkChassis
    );
    surround.rotation.x = Math.PI / 2;
    surround.position.y = 0.06;
    driverGroup.add(surround);

    // Copper Voice-Coil Winding
    const coil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.13, 48, 1, true),
      rig.copperCoil
    );
    coil.position.y = 0.12;
    driverGroup.add(coil);

    // Neodymium Magnet Ring Basket
    const magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.055, 20, 64),
      rig.rodAlloy
    );
    magnetRing.rotation.x = Math.PI / 2;
    magnetRing.position.y = 0.11;
    driverGroup.add(magnetRing);

    root.add(driverGroup);

    // ------------------------------------------------------------------
    // LAYER 4: Monoblock CNC Brushed Titanium Chamber Housing
    // ------------------------------------------------------------------
    const housingGroup = new THREE.Group();
    const housingPts = [
      new THREE.Vector2(0.88, -0.02),
      new THREE.Vector2(0.94, 0.02),
      new THREE.Vector2(0.955, 0.06),
      new THREE.Vector2(0.955, 0.25),
      new THREE.Vector2(0.91, 0.32),
      new THREE.Vector2(0.76, 0.325),
      new THREE.Vector2(0.74, 0.23),
      new THREE.Vector2(0.85, 0.21),
      new THREE.Vector2(0.88, -0.02)
    ];
    const housingGeo = new THREE.LatheGeometry(housingPts, 80);
    const housingMesh = new THREE.Mesh(housingGeo, rig.titanium);
    housingGroup.add(housingMesh);

    // Knurled Tactile Crown Dial on Right/Hero Earcup Rim
    if (opts.hasControls) {
      const crownDial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.075, 28),
        rig.accentRing
      );
      crownDial.position.set(-0.66, 0.15, -0.69);
      crownDial.rotation.z = Math.PI / 4;
      crownDial.rotation.x = Math.PI / 4;
      housingGroup.add(crownDial);
    }

    // Balanced Cable Port Collar at bottom of earcup
    const portCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.075, 0.1, 24),
      rig.rodAlloy
    );
    portCollar.position.set(-0.92, 0.12, 0);
    portCollar.rotation.z = Math.PI / 2;
    housingGroup.add(portCollar);

    root.add(housingGroup);

    // ------------------------------------------------------------------
    // LAYER 5: Signature Copper-Vermilion Flared Anodized Waveguide Ring
    // ------------------------------------------------------------------
    const waveguideGroup = new THREE.Group();
    const ringPts = [
      new THREE.Vector2(0.765, 0.324),
      new THREE.Vector2(0.725, 0.332),
      new THREE.Vector2(0.585, 0.232),
      new THREE.Vector2(0.56, 0.228),
      new THREE.Vector2(0.56, 0.205),
      new THREE.Vector2(0.755, 0.225),
      new THREE.Vector2(0.765, 0.324)
    ];
    const ringGeo = new THREE.LatheGeometry(ringPts, 80);
    const ringMesh = new THREE.Mesh(ringGeo, rig.accentRing);
    waveguideGroup.add(ringMesh);
    root.add(waveguideGroup);

    // ------------------------------------------------------------------
    // LAYER 6: Recessed Woven Stainless Open-Axis Acoustic Grille
    // ------------------------------------------------------------------
    const grilleGroup = new THREE.Group();
    const grilleDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.575, 0.575, 0.024, 64),
      rig.acousticGrille
    );
    grilleDisc.position.y = 0.222;
    grilleGroup.add(grilleDisc);

    // Hairline retainer ring around grille
    const retainer = new THREE.Mesh(
      new THREE.TorusGeometry(0.572, 0.011, 14, 64),
      rig.darkChassis
    );
    retainer.rotation.x = Math.PI / 2;
    retainer.position.y = 0.234;
    grilleGroup.add(retainer);

    root.add(grilleGroup);

    return {
      root,
      layers: {
        cushion: cushionGroup,
        baffle: baffleGroup,
        driver: driverGroup,
        housing: housingGroup,
        waveguide: waveguideGroup,
        grille: grilleGroup
      }
    };
  }

  /**
   * Builds a clean chamfered rectangular CNC block for slider clamps & yoke mounts.
   */
  function createChamferBlock(w, h, d, material) {
    const THREE = global.THREE;
    const shape = new THREE.Shape();
    const r = Math.min(w, h) * 0.18;
    const hw = w / 2;
    const hh = h / 2;

    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: d,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012
    });
    geo.center();
    return new THREE.Mesh(geo, material);
  }

  /**
   * Builds the full flagship SONANCE ARC-01 headphones (Twin-rod titanium arch,
   * suspended full-grain leather canopy, CNC slider clamps, and angled left/right earcups).
   */
  function createFullHeadphones(textures, initialVariant) {
    const THREE = global.THREE;
    const rig = createMaterialRig(textures, initialVariant);
    const model = new THREE.Group();

    // 1. Twin Parallel Titanium Tension Rods
    [-0.135, 0.135].forEach(function (zOff) {
      const rodCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.23, 0.48, zOff),
        new THREE.Vector3(-1.24, 0.88, zOff),
        new THREE.Vector3(-0.98, 1.46, zOff),
        new THREE.Vector3(0.0, 1.86, zOff),
        new THREE.Vector3(0.98, 1.46, zOff),
        new THREE.Vector3(1.24, 0.88, zOff),
        new THREE.Vector3(1.23, 0.48, zOff)
      ]);
      const rodGeo = new THREE.TubeGeometry(rodCurve, 84, 0.033, 18, false);
      model.add(new THREE.Mesh(rodGeo, rig.rodAlloy));
    });

    // 2. Suspended Contoured Lambskin Leather Canopy Strap
    const canopyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.14, 0.90, 0),
      new THREE.Vector3(-0.90, 1.35, 0),
      new THREE.Vector3(0.0, 1.67, 0),
      new THREE.Vector3(0.90, 1.35, 0),
      new THREE.Vector3(1.14, 0.90, 0)
    ]);

    const strapShape = new THREE.Shape();
    const stThick = 0.042;
    const stWidth = 0.185;
    strapShape.moveTo(-stThick, -stWidth + 0.02);
    strapShape.quadraticCurveTo(-stThick, -stWidth, 0, -stWidth);
    strapShape.quadraticCurveTo(stThick, -stWidth, stThick, -stWidth + 0.02);
    strapShape.lineTo(stThick, stWidth - 0.02);
    strapShape.quadraticCurveTo(stThick, stWidth, 0, stWidth);
    strapShape.quadraticCurveTo(-stThick, stWidth, -stThick, stWidth - 0.02);
    strapShape.closePath();

    const canopyGeo = new THREE.ExtrudeGeometry(strapShape, {
      extrudePath: canopyCurve,
      steps: 60,
      bevelEnabled: false
    });
    model.add(new THREE.Mesh(canopyGeo, rig.lambskin));

    // Edge Stitch Piping along Leather Canopy
    [-0.172, 0.172].forEach(function (zPiping) {
      const pipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.13, 0.91, zPiping),
        new THREE.Vector3(-0.89, 1.355, zPiping),
        new THREE.Vector3(0.0, 1.675, zPiping),
        new THREE.Vector3(0.89, 1.355, zPiping),
        new THREE.Vector3(1.13, 0.91, zPiping)
      ]);
      const pipeGeo = new THREE.TubeGeometry(pipeCurve, 56, 0.008, 8, false);
      model.add(new THREE.Mesh(pipeGeo, rig.darkChassis));
    });

    // 3. CNC Rectangular Slider Clamps & Lower Earcup Yoke Blocks
    [-1, 1].forEach(function (side) {
      // Upper Slider Clamp gripping twin rods & leather strap
      const upperClamp = createChamferBlock(0.14, 0.17, 0.41, rig.titanium);
      upperClamp.position.set(side * 1.18, 0.90, 0);
      upperClamp.rotation.z = -side * 0.24;
      model.add(upperClamp);

      // Accent hex screw pin on upper clamp
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.45, 16),
        rig.accentRing
      );
      screw.rotation.x = Math.PI / 2;
      screw.position.copy(upperClamp.position);
      model.add(screw);

      // Lower Yoke Mounting Block seated into earcup top rim
      const lowerBlock = createChamferBlock(0.16, 0.26, 0.39, rig.titanium);
      lowerBlock.position.set(side * 1.22, 0.52, 0);
      lowerBlock.rotation.z = side * 0.08;
      model.add(lowerBlock);
    });

    // 4. Left & Right Multi-Layer Earcups (Ergonomic Clamping Cant + Toe-In)
    const leftCup = buildEarcupAssembly(rig, { hasControls: false });
    const leftPivot = new THREE.Group();
    leftCup.root.rotation.z = Math.PI / 2; // +Y outward (-X)
    leftPivot.add(leftCup.root);
    leftPivot.position.set(-1.10, -0.34, 0);
    leftPivot.rotation.z = 0.165;
    leftPivot.rotation.y = 0.14;
    model.add(leftPivot);

    const rightCup = buildEarcupAssembly(rig, { hasControls: true });
    const rightPivot = new THREE.Group();
    rightCup.root.rotation.z = -Math.PI / 2; // +Y outward (+X)
    rightPivot.add(rightCup.root);
    rightPivot.position.set(1.10, -0.34, 0);
    rightPivot.rotation.z = -0.165;
    rightPivot.rotation.y = -0.14;
    model.add(rightPivot);

    // Center overall vertical balance around origin
    model.position.y = -0.34;

    return {
      root: model,
      rig,
      leftCup,
      rightCup
    };
  }

  /**
   * Builds the dedicated Macro Exploded Engineering Unit for Section 6 (Technology),
   * showcasing all 6 internal acoustic layers with CAD axial guide rails.
   */
  function createExplodedCadUnit(textures, initialVariant) {
    const THREE = global.THREE;
    const rig = createMaterialRig(textures, initialVariant);
    const wrapper = new THREE.Group();

    const cup = buildEarcupAssembly(rig, { hasControls: true });
    // Orient local +Y assembly axis along diagonal X/Z so exploding spreads cleanly across screen
    cup.root.rotation.z = -Math.PI / 2;
    wrapper.add(cup.root);

    // Subtle CAD Axial Guide Lines (visible as assembly explodes)
    const guideMat = new THREE.LineBasicMaterial({
      color: 0xd84a2e,
      transparent: true,
      opacity: 0.0
    });

    const guideGroup = new THREE.Group();
    [
      [0, 0.62],
      [0, -0.62],
      [0.62, 0],
      [-0.62, 0]
    ].forEach(function (pt) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-1.1, pt[0], pt[1]),
        new THREE.Vector3(1.3, pt[0], pt[1])
      ]);
      guideGroup.add(new THREE.Line(lineGeo, guideMat));
    });
    wrapper.add(guideGroup);

    function applyExplode(amount) {
      const e = Math.max(0, Math.min(1, amount));
      cup.layers.cushion.position.y = -0.88 * e;
      cup.layers.baffle.position.y = -0.44 * e;
      cup.layers.driver.position.y = -0.02 * e;
      cup.layers.housing.position.y = 0.42 * e;
      cup.layers.waveguide.position.y = 0.84 * e;
      cup.layers.grille.position.y = 1.18 * e;
      guideMat.opacity = e * 0.32;
    }

    return {
      root: wrapper,
      rig,
      cup,
      applyExplode
    };
  }

  SONANCE.Product3D = {
    createFullHeadphones,
    createExplodedCadUnit,
    setMaterialRigTarget,
    stepMaterialRigLerp
  };
})(window);

