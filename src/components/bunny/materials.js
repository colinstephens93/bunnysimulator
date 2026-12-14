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
  // New textured assets preserve their authored PBR appearance, with alpha-tested
  // silhouette fur tufts kept Early-Z friendly (alphaTest + depthWrite) for iOS TBDR.
  if (legacy) {
    if (source.name === 'Fur_Cream') material.color.lerp(new THREE.Color(0.95, 0.72, 0.45), 0.25)
    material.roughness = 0.9
    if (material.isMeshPhysicalMaterial) {
      material.sheen = 1
      material.sheenRoughness = 0.5
      material.sheenColor.set('#fff3df')
    }
  } else if (source.name === 'Fur_Tufts') {
    material.transparent = false
    material.alphaTest = Math.max(material.alphaTest || 0, 0.34)
    material.depthWrite = true
    material.side = THREE.DoubleSide
  }
  if (color !== undefined) material.color.set(color)
  material.userData.base = material.color.clone()
  return material
}
