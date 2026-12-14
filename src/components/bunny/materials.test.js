import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { createFurMaterial } from './materials'

describe('fur asset materials', () => {
  it('retains authored PBR maps and cutout settings on an independent material', () => {
    const map = new THREE.Texture()
    map.channel = 1
    const source = new THREE.MeshStandardMaterial({
      map, normalMap: new THREE.Texture(), roughnessMap: new THREE.Texture(),
      aoMap: new THREE.Texture(), alphaMap: new THREE.Texture(),
      color: '#bca383', roughness: 0.67, alphaTest: 0.4,
      side: THREE.FrontSide, normalScale: new THREE.Vector2(0.3, 0.7)
    })
    source.name = 'Fur_Cream'
    const material = createFurMaterial(source)
    expect(material).not.toBe(source)
    expect(material.defines).toHaveProperty('PHYSICAL')
    for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'alphaMap']) {
      expect(material[key]).toBe(source[key])
    }
    expect(material.map.channel).toBe(1)
    expect(material.normalScale.equals(source.normalScale)).toBe(true)
    expect(material.alphaTest).toBe(0.4)
    expect(material.side).toBe(THREE.FrontSide)
    expect(material.roughness).toBe(0.67)
    expect(material.color.equals(source.color)).toBe(true)
    material.color.set('red')
    expect(source.color.getHexString()).toBe('bca383')
    expect(material.userData.base.getHexString()).toBe('bca383')
  })

  it('preserves physical extensions supplied by an artist', () => {
    const source = new THREE.MeshPhysicalMaterial({ sheen: 0.3, clearcoat: 0.2, transmission: 0.1 })
    source.sheenColor.set('#decbaa')
    const material = createFurMaterial(source)
    expect(material.sheen).toBe(0.3)
    expect(material.clearcoat).toBe(0.2)
    expect(material.transmission).toBe(0.1)
    expect(material.sheenColor.equals(source.sheenColor)).toBe(true)
  })

  it('keeps the bundled plush look opt-in and friend tints isolated', () => {
    const source = new THREE.MeshStandardMaterial({ color: '#eee0cc' })
    source.name = 'Fur_Cream'
    const player = createFurMaterial(source, { legacy: true })
    const friend = createFurMaterial(source, { legacy: true, color: '#a7a7b3' })
    expect(player.sheen).toBe(1)
    expect(player.roughness).toBe(0.9)
    expect(friend.color.getHexString()).toBe('a7a7b3')
    expect(friend.userData.base.equals(friend.color)).toBe(true)
    expect(player.color.equals(friend.color)).toBe(false)
    expect(source.color.getHexString()).toBe('eee0cc')
  })

  it('enforces Early-Z alphaTest and depthWrite on silhouette Fur_Tufts cards', () => {
    const source = new THREE.MeshStandardMaterial({ transparent: true, alphaTest: 0, depthWrite: false })
    source.name = 'Fur_Tufts'
    const tufts = createFurMaterial(source)
    expect(tufts.transparent).toBe(false)
    expect(tufts.alphaTest).toBeGreaterThanOrEqual(0.34)
    expect(tufts.depthWrite).toBe(true)
    expect(tufts.side).toBe(THREE.DoubleSide)
  })
})
