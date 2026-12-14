import { Html } from '@react-three/drei'
import { useGame } from '../../store'
import Icon from '../Icons'

// Thought bubble above the bunny's head: sleepy, melting, or a need.
export default function Bubble() {
  const icon = useGame((s) => {
    if (s.bubble === 'tired') return 'zzz'
    if (s.bubble === 'melting') return 'heart'
    if (s.needs.food < 25) return 'carrot'
    if (s.needs.water < 25) return 'drop'
    if (s.needs.clean < 20) return 'brush'
    return null
  })
  if (!icon) return null
  return (
    <Html position={[0, 0.95, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`bubble bubble-${icon}`}>
        {icon === 'zzz' ? <span className="zzz">z<small>z</small><small>z</small></span> : <Icon name={icon} size={22} />}
      </div>
    </Html>
  )
}
