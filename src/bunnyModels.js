import { useGLTF } from '@react-three/drei'

// The bunny designs the player can choose between (Settings > Bunny design).
// All share the same 19-joint skeleton and core clip contract; per-design fit
// values live here in the bunny's rest-pose space (glTF Y-up, facing -Z before
// model.js flips Y by PI).
export const BUNNY_MODELS = {
  lifelike: {
    label: 'Lifelike',
    legacyFur: false,
    softBlush: true,
    url: import.meta.env.BASE_URL + 'bunny-lifelike.glb',
    blush: [0.008, -0.036, 0.004], // subtle warm cheek glow under each eye
    accessories: {
      bow: { bone: 'Head', pos: [0.056, 0.405, -0.055], rot: [0.12, 0, -0.45] },
      crown: { bone: 'Head', pos: [0, 0.402, -0.088], rot: [0.18, 0, 0] },
      hat: { bone: 'Head', pos: [-0.015, 0.468, -0.085], rot: [0.08, 0, 0.2] },
      scarf: { bone: 'Neck', pos: [0, 0.215, -0.068], rot: [0.24, 0, 0] }
    }
  },
  new: {
    label: 'Plush',
    legacyFur: true,
    url: import.meta.env.BASE_URL + 'bunny.glb',
    blush: [0.02, -0.04, 0.01], // offset from each eye to the cheek
    accessories: {
      bow: { bone: 'Head', pos: [0.07, 0.49, 0.13], rot: [0.1, 0, -0.45] },
      crown: { bone: 'Head', pos: [0, 0.46, 0.14], rot: [0.22, 0, 0] },
      hat: { bone: 'Head', pos: [-0.025, 0.55, 0.14], rot: [0.1, 0, 0.25] },
      scarf: { bone: 'Neck', pos: [0, 0.21, 0.06], rot: [0.28, 0, 0] }
    }
  },
  classic: {
    label: 'Classic',
    legacyFur: true,
    url: import.meta.env.BASE_URL + 'bunny-classic.glb',
    blush: [0.014, -0.045, -0.008],
    accessories: {
      bow: { bone: 'Head', pos: [0.07, 0.53, 0.15], rot: [0.1, 0, -0.45] },
      crown: { bone: 'Head', pos: [0, 0.515, 0.15], rot: [0.22, 0, 0] },
      hat: { bone: 'Head', pos: [-0.025, 0.6, 0.16], rot: [0.1, 0, 0.25] },
      scarf: { bone: 'Neck', pos: [0, 0.29, 0.06], rot: [0.28, 0, 0] }
    }
  }
}

export const DEFAULT_BUNNY_MODEL = 'lifelike'

export function bunnyModel(key) {
  return BUNNY_MODELS[key] || BUNNY_MODELS[DEFAULT_BUNNY_MODEL]
}

// Start downloading designs ahead of time. Only the chosen design is fetched
// before the game starts; the others are fetched quietly afterwards so that
// switching designs in Settings is instant.
export function preloadBunnyModels(keys = Object.keys(BUNNY_MODELS)) {
  for (const key of keys) useGLTF.preload(bunnyModel(key).url)
}
