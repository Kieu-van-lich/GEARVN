/* ==========================================================================
   SONANCE — ARC-01 | CENTRALIZED BRAND, VARIANT & PRODUCT CONFIGURATION
   ========================================================================== */

(function (global) {
  'use strict';

  const SONANCE = (global.SONANCE = global.SONANCE || {});

  SONANCE.DATA = {
    brandName: 'SONANCE',
    productName: 'ARC-01',
    productCategory: 'Architectural Open-Back Spatial Headphones',
    targetCustomer: 'Sound architects, mastering engineers, and modern design purists',
    basePrice: 890,
    currency: '$',
    slogan: 'Silence, Sculpted in Titanium.',
    shortDescription:
      'Machined from solid Grade-5 aerospace titanium with 50mm pure beryllium transducers, copper-vermilion acoustic waveguides, and hand-lasted Italian lambskin.',

    variants: [
      {
        id: 'obsidian-vermilion',
        code: 'ARC-01 // ED.01-OV',
        name: 'Obsidian Vermilion',
        shortLabel: 'Signature Edition',
        materials: 'Smoked Brushed Titanium · Burnt Vermilion Ring · Charcoal Lambskin',
        finishNote: 'PVD-brushed dark Grade-5 titanium paired with our signature copper-vermilion anodized acoustic flare.',
        cssAccent: '#D84A2E',
        cssGlow: 'rgba(216, 74, 46, 0.20)',
        swatchPrimary: '#4E4C49',
        swatchCushion: '#18191C',
        swatchAccent: '#C9522B',
        imageFilter: 'none',
        pbr: {
          metalColor: 0x86827b,
          metalRoughness: 0.25,
          metalMetalness: 0.90,
          rodColor: 0x9e9a93,
          ringColor: 0xd4522a,
          ringRoughness: 0.23,
          ringMetalness: 0.86,
          leatherColor: 0x1a1b1f,
          meshColor: 0x6e6c68,
          driverColor: 0xd98e62
        }
      },
      {
        id: 'raw-titanium',
        code: 'ARC-01 // ED.02-RT',
        name: 'Raw Titanium',
        shortLabel: 'Natural Alloy',
        materials: ' Bead-Blasted Silver Titanium · Champagne Brass Ring · Stone Lambskin',
        finishNote: 'Uncoated aerospace titanium lathe-turned to a satin lustre with warm champagne brass acoustic trim.',
        cssAccent: '#C89B6E',
        cssGlow: 'rgba(200, 155, 110, 0.20)',
        swatchPrimary: '#B8B7B2',
        swatchCushion: '#2B2B2E',
        swatchAccent: '#C89B6E',
        imageFilter: 'brightness(1.08) saturate(0.82)',
        pbr: {
          metalColor: 0xc2c1bc,
          metalRoughness: 0.23,
          metalMetalness: 0.94,
          rodColor: 0xd4d3ce,
          ringColor: 0xc89662,
          ringRoughness: 0.22,
          ringMetalness: 0.90,
          leatherColor: 0x262629,
          meshColor: 0x767571,
          driverColor: 0xd8a46e
        }
      },
      {
        id: 'cobalt-nocturne',
        code: 'ARC-01 // ED.03-CN',
        name: 'Cobalt Nocturne',
        shortLabel: 'Studio Stealth',
        materials: 'Matte Carbon PVD Titanium · Deep Cobalt Ring · Midnight Lambskin',
        finishNote: 'Ultra-low-reflectance nocturnal carbon PVD finish engineered for dark mastering suites.',
        cssAccent: '#4D82B8',
        cssGlow: 'rgba(77, 130, 184, 0.22)',
        swatchPrimary: '#23252A',
        swatchCushion: '#111215',
        swatchAccent: '#4D82B8',
        imageFilter: 'hue-rotate(188deg) saturate(0.85) brightness(0.95)',
        pbr: {
          metalColor: 0x2c2e34,
          metalRoughness: 0.33,
          metalMetalness: 0.87,
          rodColor: 0x4a4d56,
          ringColor: 0x3d73ab,
          ringRoughness: 0.25,
          ringMetalness: 0.88,
          leatherColor: 0x111215,
          meshColor: 0x25272c,
          driverColor: 0x5c8ec2
        }
      },
      {
        id: 'sage-mineral',
        code: 'ARC-01 // ED.04-SM',
        name: 'Sage Mineral',
        shortLabel: 'Architectural Archive',
        materials: 'Celadon Anodized Alloy · Warm Bronze Ring · Espresso Lambskin',
        finishNote: 'Organic mineral-oxide anodization inspired by Nordic weathered copper and brutalist slate.',
        cssAccent: '#7C9A82',
        cssGlow: 'rgba(124, 154, 130, 0.21)',
        swatchPrimary: '#6E7B71',
        swatchCushion: '#231F1D',
        swatchAccent: '#B5835A',
        imageFilter: 'hue-rotate(68deg) saturate(0.72) brightness(1.02)',
        pbr: {
          metalColor: 0x738075,
          metalRoughness: 0.28,
          metalMetalness: 0.88,
          rodColor: 0x959d96,
          ringColor: 0xb67d50,
          ringRoughness: 0.25,
          ringMetalness: 0.87,
          leatherColor: 0x221e1c,
          meshColor: 0x464d47,
          driverColor: 0xc98b5b
        }
      }
    ],

    options: [
      {
        id: 'standard-studio',
        name: 'Standard Atelier Kit',
        detail: 'Braided OFC 3.5mm / 6.35mm cable + Wool Monolith Case',
        priceDelta: 0
      },
      {
        id: 'mastering-xlr',
        name: 'Balanced XLR Mastering Kit',
        detail: 'Adds Silver-Plated 4-Pin XLR + 4.4mm Pentaconn Reference Cables',
        priceDelta: 70
      },
      {
        id: 'monogram-edition',
        name: 'Bespoke Monogram Edition',
        detail: 'Precision laser-etched 3-character initials on inner titanium yoke',
        priceDelta: 40
      }
    ],

    features: [
      {
        index: '01',
        id: 'driver',
        partLabel: '50MM PURE BERYLLIUM DOME & VOICE COIL',
        title: '50mm Pure Beryllium Transducers',
        description:
          'Vapor-deposited W-profile beryllium diaphragms achieve ultra-fast transient recovery across 5 Hz – 52 kHz with less than 0.04% total harmonic distortion.',
        spec: 'THD < 0.04% @ 1 kHz / 100 dB SPL',
        explodeAmount: 0.92,
        targetRotationY: -0.58,
        targetRotationX: 0.16
      },
      {
        index: '02',
        id: 'chamber',
        partLabel: 'CNC GRADE-5 TITANIUM ACOUSTIC HOUSING',
        title: 'Monoblock CNC Titanium Chambers',
        description:
          'Milled over four hours from a solid billet of Grade-5 Ti-6Al-4V alloy to eliminate parasitic cabinet resonance while maintaining effortless structural balance.',
        spec: '5-AXIS MILLED TI-6AL-4V BILLET',
        explodeAmount: 0.65,
        targetRotationY: 0.45,
        targetRotationX: -0.12
      },
      {
        index: '03',
        id: 'waveguide',
        partLabel: 'ANODIZED WAVEGUIDE & OPEN ACOUSTIC GRILLE',
        title: 'Open-Axis Spatial Waveguide',
        description:
          'Our signature flared chamfer ring and micro-woven stainless acoustic grille decompress back-wave pressure for an expansive, holographic soundstage.',
        spec: 'OPEN-AXIS LAMINAR AIRFLOW',
        explodeAmount: 0.82,
        targetRotationY: 0.78,
        targetRotationX: 0.08
      },
      {
        index: '04',
        id: 'cushion',
        partLabel: 'ASYMMETRIC LAMBSKIN MEMORY SEAL',
        title: 'Hand-Lasted Italian Lambskin Seal',
        description:
          'Breathable full-grain lambskin wraps dual-density slow-rebound acoustic foam, magnetically seated for instant serviceability and zero-fatigue marathons.',
        spec: 'MAGNETIC BAYONET MOUNT · 365G TOTAL',
        explodeAmount: 1.0,
        targetRotationY: -0.82,
        targetRotationX: -0.06
      }
    ]
  };
})(window);
