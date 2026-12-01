"use client"

import { useEffect } from "react"

const burst = (x: number, y: number, count = 1, spread = 1) =>
  window.dispatchEvent(new CustomEvent("butterflies:burst", { detail: { x, y, count, spread } }))

/** Count-up numbers and painted headings. */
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
          // One butterfly per row of results, released by its first number.
          if (el === el.closest(".results")?.querySelector("b")) {
            const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top, 1, .5)
          }
        }
      }
      requestAnimationFrame(tick)
    }), { threshold: .8 })
    if (!reduced) numbers.forEach((n) => { n.textContent = /^\d/.test(n.textContent || "") ? "0" : ""; counter.observe(n) })
    cleanups.push(() => { counter.disconnect(); finals.forEach((text, el) => { el.textContent = text }) })

    return () => cleanups.forEach((c) => c())
  }, [])
  return null
}
