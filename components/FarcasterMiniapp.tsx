'use client'
import { sdk } from '@farcaster/miniapp-sdk'
import { useEffect } from 'react'

export function FarcasterMiniapp() {
  useEffect(() => {
    let done = false
    const fire = async () => {
      if (done) return
      done = true
      await sdk.actions.ready()
    }
    // fire once layout-affecting work settles
    const id = requestAnimationFrame(() => setTimeout(fire, 0))
    return () => cancelAnimationFrame(id)
  }, [])

  return null
}
