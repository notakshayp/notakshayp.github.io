"use client"

import { useEffect } from "react"

const burst = (x: number, y: number, count = 1, spread = 1) =>
  window.dispatchEvent(new CustomEvent("butterflies:burst", { detail: { x, y, count, spread } }))

/** Count-up numbers, painted headings and the hidden "bloom". */
export function Delight() {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const cleanups: (() => void)[] = []

    // Headings paint themselves in like a watercolor wash as they scroll into view.
    const headings = document.querySelectorAll<HTMLElement>(".section-title h2, .tool-area h2, .contact-guide h2, .case-main h3, .hero-guide h1")
    const painter = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return
      entry.target.classList.add("painted"); painter.unobserve(entry.target)
    }), { threshold: .45 })
    if (!reduced) headings.forEach((h) => { h.classList.add("paint"); painter.observe(h) })
    cleanups.push(() => painter.disconnect())

    // Impact numbers count up, and a butterfly lifts off each one as it lands.
    const numbers = document.querySelectorAll<HTMLElement>(".results b")
    const finals = new Map<HTMLElement, string>()
    numbers.forEach((n) => finals.set(n, n.textContent || ""))
    const counter = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return
      const el = entry.target as HTMLElement, text = finals.get(el) || ""
      counter.unobserve(el)
      const match = text.match(/^(\d+)(.*)$/), start = performance.now(), duration = 1500
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / duration), eased = 1 - Math.pow(1 - p, 3)
        el.textContent = match ? `${Math.round(Number(match[1]) * eased)}${p === 1 ? match[2] : ""}` : text.slice(0, Math.ceil(text.length * eased))
        if (p < 1) requestAnimationFrame(tick)
        else {
          el.classList.add("landed")
          const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top, 1, .5)
        }
      }
      requestAnimationFrame(tick)
    }), { threshold: .8 })
    if (!reduced) numbers.forEach((n) => { n.textContent = /^\d/.test(n.textContent || "") ? "0" : ""; counter.observe(n) })
    cleanups.push(() => { counter.disconnect(); finals.forEach((text, el) => { el.textContent = text }) })

    // The hidden bloom: click the name ten times, or type "bloom".
    const hint = document.querySelector<HTMLElement>(".bloom-hint")
    const readCount = () => { try { return Number(localStorage.getItem("bloom-found") || 0) } catch { return 0 } }
    const showCount = (n: number) => { if (hint && n) hint.textContent = `🦋 you’ve found the bloom ${n}× on this device` }
    showCount(readCount())
    const bloom = () => {
      const rail = document.querySelector(".rail")?.getBoundingClientRect()
      const y = rail && rail.bottom > 0 ? rail.top + rail.height / 2 : innerHeight / 2
      burst(innerWidth / 2, y, innerWidth < 700 ? 26 : 44, 2)
      document.documentElement.classList.add("blooming")
      setTimeout(() => document.documentElement.classList.remove("blooming"), 1600)
      const n = readCount() + 1
      try { localStorage.setItem("bloom-found", String(n)) } catch {}
      showCount(n)
      const toast = document.createElement("div")
      toast.className = "bloom-toast"; toast.textContent = n === 1 ? "🦋 you found the bloom" : `🦋 bloom #${n}`
      document.body.appendChild(toast); setTimeout(() => toast.remove(), 3200)
    }
    let clicks: number[] = []
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (!target.classList?.contains("rail")) return
      const now = performance.now()
      clicks = [...clicks.filter((t) => now - t < 4000), now]
      burst(event.clientX, event.clientY, 1, .6)
      if (clicks.length >= 10) { clicks = []; bloom() }
    }
    let typed = ""
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]")) return
      typed = (typed + event.key.toLowerCase()).slice(-5)
      if (typed === "bloom") { typed = ""; bloom() }
    }
    document.addEventListener("click", onClick)
    document.addEventListener("keydown", onKey)
    cleanups.push(() => { document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey) })
    return () => cleanups.forEach((c) => c())
  }, [])
  return null
}
