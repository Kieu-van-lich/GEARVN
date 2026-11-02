/* ==========================================================================
   SONANCE — ARC-01 | THREE.JS INTERACTIVE STAGES (HERO, TECH CAD, VARIANT)
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  function initThreeStages() {
    if (!global.THREE || !SONANCE.Textures || !SONANCE.Product3D) {
      console.warn('Three.js or SONANCE 3D modules unavailable.');
      return null;
    }

    const THREE = global.THREE;
    const prefersReducedMotion =
      global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const sharedTextures = SONANCE.Textures.createProceduralTextures();
    const initialVariant = SONANCE.DATA.variants[0];
    const activeStages = [];

    /**
     * Helper to attach intuitive pointer drag-to-orbit + resize handling to a stage.
     */
    function setupStageInteraction(container, camera, renderer, orbitState) {
      let isPointerDown = false;
      let prevX = 0;
      let prevY = 0;

      container.addEventListener('pointerdown', function (e) {
        isPointerDown = true;
        prevX = e.clientX;
        prevY = e.clientY;
        orbitState.userInteracting = true;
        if (SONANCE.Cursor) SONANCE.Cursor.setDragging(true);
      });

      global.addEventListener('pointermove', function (e) {
        // Subtle normalized cursor parallax
        orbitState.mouseX = (e.clientX / global.innerWidth) * 2 - 1;
        orbitState.mouseY = (e.clientY / global.innerHeight) * 2 - 1;

        if (!isPointerDown) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;

        orbitState.targetRotY += dx * 0.0085;
        orbitState.targetRotX = Math.max(
          -0.65,
          Math.min(0.65, orbitState.targetRotX + dy * 0.0065)
        );
      });

      function endDrag() {
        if (!isPointerDown) return;
        isPointerDown = false;
        orbitState.userInteracting = false;
        if (SONANCE.Cursor) SONANCE.Cursor.setDragging(false);
      }

      global.addEventListener('pointerup', endDrag);
      global.addEventListener('pointercancel', endDrag);

      function handleResize() {
        const w = container.clientWidth || 300;
        const h = container.clientHeight || 300;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }

      handleResize();
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);
    }

    /**
     * Adds balanced three-point studio lighting to a Three.js scene.
     */
    function populateStudioLights(scene, accentHex) {
      const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.4);
      keyLight.position.set(4.5, 6.0, 5.5);
      scene.add(keyLight);

      const frontFill = new THREE.DirectionalLight(0xfef6ec, 1.25);
      frontFill.position.set(2.2, 0.8, 6.2);
      scene.add(frontFill);

      const rimLight = new THREE.DirectionalLight(0xdbe8ff, 1.75);
      rimLight.position.set(-5.5, 3.5, -4.5);
      scene.add(rimLight);

      const accentSpot = new THREE.PointLight(accentHex || 0xd84a2e, 2.5, 12);
      accentSpot.position.set(2.8, -2.2, 2.6);
      scene.add(accentSpot);

      const ambient = new THREE.AmbientLight(0xffffff, 0.45);
      scene.add(ambient);

      return { accentSpot };
    }

    /**
     * Safely creates a WebGLRenderer with graceful fallback if hardware WebGL is unavailable.
     */
    function createSafeRenderer(canvasEl) {
      try {
        const r = new THREE.WebGLRenderer({
          canvas: canvasEl,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance'
        });
        r.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
        r.toneMapping = THREE.ACESFilmicToneMapping;
        return r;
      } catch (err) {
        console.warn('WebGL context unavailable on this device:', err);
        return null;
      }
    }

    // =========================================================================
    // STAGE 1: FULL-SCREEN HERO 3D STAGE (#hero-canvas)
    // =========================================================================
    const heroCanvas = document.getElementById('hero-canvas');
    const heroWrap = document.querySelector('.hero__stage-wrap');
    let heroApi = null;

    if (heroCanvas && heroWrap) {
      const renderer = createSafeRenderer(heroCanvas);
      if (renderer) {
        renderer.toneMappingExposure = 1.18;

      const scene = new THREE.Scene();
      scene.environment = SONANCE.Textures.createStudioEnvironment(renderer);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
      camera.position.set(0, 0.04, 6.95);

      const lights = populateStudioLights(scene, initialVariant.pbr.ringColor);
      const headphones = SONANCE.Product3D.createFullHeadphones(sharedTextures, initialVariant);

      // Frame slightly right on wide desktop so asymmetric left headline breathes cleanly
      const stagePivot = new THREE.Group();
      stagePivot.position.set(
        global.innerWidth > 1120 ? 0.68 : 0,
        global.innerWidth > 1120 ? 0.08 : 0.02,
        0
      );
      stagePivot.add(headphones.root);
      scene.add(stagePivot);

      // Subtle architectural acoustic halo ring behind headphones
      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.95, 0.005, 8, 120),
        new THREE.MeshBasicMaterial({
          color: initialVariant.pbr.ringColor,
          transparent: true,
          opacity: 0.24
        })
      );
      haloRing.position.set(0, -0.05, -0.65);
      stagePivot.add(haloRing);

      const orbit = {
        rotX: 0.12,
        rotY: -0.56, // Classic three-quarter hero angle showing both cushion & copper ring!
        targetRotX: 0.12,
        targetRotY: -0.56,
        mouseX: 0,
        mouseY: 0,
        userInteracting: false,
        isVisible: true
      };

      setupStageInteraction(heroWrap, camera, renderer, orbit);

      heroApi = {
        canvas: heroCanvas,
        orbit,
        setVariant: function (variant) {
          SONANCE.Product3D.setMaterialRigTarget(headphones.rig, variant);
          lights.accentSpot.color.setHex(variant.pbr.ringColor);
          haloRing.material.color.setHex(variant.pbr.ringColor);
        },
        renderFrame: function (time) {
          if (!orbit.isVisible) return;

          const isDesktopWide = global.innerWidth > 1120;
          const targetOffsetX = isDesktopWide ? 0.68 : 0;
          const targetOffsetY = isDesktopWide ? 0.08 : 0.02;
          stagePivot.position.x += (targetOffsetX - stagePivot.position.x) * 0.08;
          stagePivot.position.y += (targetOffsetY - stagePivot.position.y) * 0.08;

          if (!prefersReducedMotion && !orbit.userInteracting) {
            orbit.targetRotY += 0.0018;
          }

          const parallaxX = prefersReducedMotion ? 0 : orbit.mouseY * 0.08;
          const parallaxY = prefersReducedMotion ? 0 : orbit.mouseX * 0.12;

          orbit.rotX += (orbit.targetRotX + parallaxX - orbit.rotX) * 0.07;
          orbit.rotY += (orbit.targetRotY + parallaxY - orbit.rotY) * 0.07;

          headphones.root.rotation.x = orbit.rotX;
          headphones.root.rotation.y = orbit.rotY;

          // Subtle organic float
          const floatY = prefersReducedMotion ? 0 : Math.sin(time * 0.0014) * 0.055;
          headphones.root.position.y = -0.34 + floatY;

          haloRing.rotation.z = time * 0.0002;
          haloRing.rotation.y = orbit.rotY * 0.22;

          SONANCE.Product3D.stepMaterialRigLerp(headphones.rig, 0.09);
          renderer.render(scene, camera);
        }
      };

      activeStages.push(heroApi);
      }
    }

    // =========================================================================
    // STAGE 2: TECHNOLOGY EXPLODED CAD ASSEMBLY (#tech-canvas)
    // =========================================================================
    const techCanvas = document.getElementById('tech-canvas');
    const techWrap = document.querySelector('.tech-visual__canvas-wrap');
    let techApi = null;

    if (techCanvas && techWrap) {
      const renderer = createSafeRenderer(techCanvas);
      if (renderer) {
        renderer.toneMappingExposure = 1.22;

      const scene = new THREE.Scene();
      scene.environment = SONANCE.Textures.createStudioEnvironment(renderer);

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
      camera.position.set(0, 0.1, 4.85);

      const lights = populateStudioLights(scene, initialVariant.pbr.ringColor);
      const cadUnit = SONANCE.Product3D.createExplodedCadUnit(sharedTextures, initialVariant);
      scene.add(cadUnit.root);

      const orbit = {
        rotX: 0.16,
        rotY: -0.58,
        targetRotX: 0.16,
        targetRotY: -0.58,
        explodeCurrent: 0.85,
        explodeTarget: 0.85,
        mouseX: 0,
        mouseY: 0,
        userInteracting: false,
        isVisible: false
      };

      setupStageInteraction(techWrap, camera, renderer, orbit);

      techApi = {
        canvas: techCanvas,
        orbit,
        setVariant: function (variant) {
          SONANCE.Product3D.setMaterialRigTarget(cadUnit.rig, variant);
          lights.accentSpot.color.setHex(variant.pbr.ringColor);
        },
        setExplode: function (val) {
          orbit.explodeTarget = Math.max(0, Math.min(1, val));
        },
        focusFeature: function (feature) {
          orbit.explodeTarget = feature.explodeAmount;
          orbit.targetRotY = feature.targetRotationY;
          orbit.targetRotX = feature.targetRotationX;
        },
        renderFrame: function (time) {
          if (!orbit.isVisible) return;

          orbit.explodeCurrent += (orbit.explodeTarget - orbit.explodeCurrent) * 0.08;
          cadUnit.applyExplode(orbit.explodeCurrent);

          if (!prefersReducedMotion && !orbit.userInteracting) {
            orbit.targetRotY += 0.0009;
          }

          orbit.rotX += (orbit.targetRotX - orbit.rotX) * 0.07;
          orbit.rotY += (orbit.targetRotY - orbit.rotY) * 0.07;

          cadUnit.root.rotation.x = orbit.rotX;
          cadUnit.root.rotation.y = orbit.rotY;
          cadUnit.root.position.y = prefersReducedMotion ? 0 : Math.sin(time * 0.0016) * 0.03;

          SONANCE.Product3D.stepMaterialRigLerp(cadUnit.rig, 0.09);
          renderer.render(scene, camera);
        }
      };

      activeStages.push(techApi);
      }
    }

    // =========================================================================
    // STAGE 3: VARIANT / COLORWAY STUDIO TURNTABLE (#variant-canvas)
    // =========================================================================
    const variantCanvas = document.getElementById('variant-canvas');
    const variantWrap = document.querySelector('.variant-preview-stage');
    let variantApi = null;

    if (variantCanvas && variantWrap) {
      const renderer = createSafeRenderer(variantCanvas);
      if (renderer) {
        renderer.toneMappingExposure = 1.2;

      const scene = new THREE.Scene();
      scene.environment = SONANCE.Textures.createStudioEnvironment(renderer);

      const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 40);
      camera.position.set(0, 0.05, 5.7);

      const lights = populateStudioLights(scene, initialVariant.pbr.ringColor);
      const studioModel = SONANCE.Product3D.createFullHeadphones(sharedTextures, initialVariant);
      scene.add(studioModel.root);

      const orbit = {
        rotX: 0.1,
        rotY: 0.55,
        targetRotX: 0.1,
        targetRotY: 0.55,
        mouseX: 0,
        mouseY: 0,
        userInteracting: false,
        isVisible: false
      };

      setupStageInteraction(variantWrap, camera, renderer, orbit);

      variantApi = {
        canvas: variantCanvas,
        orbit,
        setVariant: function (variant, spinImpulse) {
          SONANCE.Product3D.setMaterialRigTarget(studioModel.rig, variant);
          lights.accentSpot.color.setHex(variant.pbr.ringColor);
          if (spinImpulse && !prefersReducedMotion) {
            orbit.targetRotY += 0.55;
          }
        },
        renderFrame: function (time) {
          if (!orbit.isVisible) return;

          if (!prefersReducedMotion && !orbit.userInteracting) {
            orbit.targetRotY += 0.0024;
          }

          orbit.rotX += (orbit.targetRotX - orbit.rotX) * 0.08;
          orbit.rotY += (orbit.targetRotY - orbit.rotY) * 0.08;

          studioModel.root.rotation.x = orbit.rotX;
          studioModel.root.rotation.y = orbit.rotY;
          studioModel.root.position.y = -0.34 + (prefersReducedMotion ? 0 : Math.sin(time * 0.0015) * 0.04);

          SONANCE.Product3D.stepMaterialRigLerp(studioModel.rig, 0.09);
          renderer.render(scene, camera);
        }
      };

      activeStages.push(variantApi);
      }
    }

    // Visibility-gated RAF loop so offscreen canvases consume 0% GPU
    if ('IntersectionObserver' in global) {
      const visObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            const match = activeStages.find(function (s) {
              return s.canvas === entry.target;
            });
            if (match) {
              match.orbit.isVisible = entry.isIntersecting;
            }
          });
        },
        { threshold: 0.02 }
      );

      activeStages.forEach(function (stage) {
        visObserver.observe(stage.canvas);
      });
    }

    function animate(now) {
      for (let i = 0; i < activeStages.length; i++) {
        activeStages[i].renderFrame(now);
      }
      global.requestAnimationFrame(animate);
    }
    global.requestAnimationFrame(animate);

    return {
      setVariantAll: function (variant) {
        if (heroApi) heroApi.setVariant(variant);
        if (techApi) techApi.setVariant(variant);
        if (variantApi) variantApi.setVariant(variant, true);
      },
      setTechExplode: function (val) {
        if (techApi) techApi.setExplode(val);
      },
      focusTechFeature: function (feature) {
        if (techApi) techApi.focusFeature(feature);
      }
    };
  }

  SONANCE.Stages = {
    initThreeStages
  };
})(window);
