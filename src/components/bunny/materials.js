import * as THREE from 'three'

// Each bunny owns its tintable material, but shares the loader's immutable
// textures. Preserve authored maps, UV channels, alpha and physical extensions.
export function createFurMaterial(source, { legacy = false, color } = {}) {
  let material
  if (source.isMeshStandardMaterial && !source.isMeshPhysicalMaterial) {
    material = new THREE.MeshPhysicalMaterial()
    THREE.MeshStandardMaterial.prototype.copy.call(material, source)
    material.defines = { ...source.defines, STANDARD: '', PHYSICAL: '' }
  } else {
    material = source.clone()
  }

  // Only the bundled, untextured designs opt into the original plush styling.
  // New assets default to their authored appearance.
  if (legacy) {
    if (source.name === 'Fur_Cream') material.color.lerp(new THREE.Color(0.95, 0.72, 0.45), 0.25)
    material.roughness = 0.9
    if (material.isMeshPhysicalMaterial) {
      material.sheen = 1
      material.sheenRoughness = 0.5
      material.sheenColor.set('#fff3df')
    }
  }
  if (color !== undefined) material.color.set(color)
  material.userData.base = material.color.clone()
  return material
}
