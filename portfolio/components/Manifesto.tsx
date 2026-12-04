"use client"

import { useEffect, useRef, useState } from "react"

const lead = ["Clear", "ownership.", "Useful", "automation."]
const last = ["Calm", "systems."]

// The manifesto inks in word by word as it scrolls through the screen, and once it's
// written, a pen underlines the last line, like a note in the margin of a field guide.
export function Manifesto() {
  const ref = useRef<HTMLElement>(null)
  const [p, setP] = useState(1)

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const measure = () => {
      frame = 0
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const vh = innerHeight
      setP(Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (vh * 0.55))))
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure) }
    measure()
    addEventListener("scroll", onScroll, { passive: true })
    addEventListener("resize", onScroll)
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); cancelAnimationFrame(frame) }
  }, [])

  const n = lead.length + last.length
  const ink = (i: number) => ({ opacity: 0.14 + 0.86 * Math.min(1, Math.max(0, p * (n + 1) - i)) })
  const pen = Math.min(1, Math.max(0, (p - 0.86) / 0.14))

  return <section className="manifesto" ref={ref}>
    <p>
      {lead.map((w, i) => <span key={w} className="ink-word" style={ink(i)}>{w} </span>)}
      <span className="ink-last">
        {last.map((w, i) => <span key={w} className="ink-word" style={ink(lead.length + i)}>{w}{i < last.length - 1 ? " " : ""}</span>)}
        <svg className="ink-pen" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
          <path d="M3 15C46 8 95 6 148 9s104 6 149-3M28 20c58-5 132-6 214-2" pathLength={1} style={{ strokeDashoffset: 1 - pen }} />
        </svg>
      </span>
    </p>
  </section>
}
