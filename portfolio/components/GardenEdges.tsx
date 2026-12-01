"use client"

import { useEffect, useRef } from "react"

const leafColors = ["#9cc7a4", "#b9d6a0", "#7fb08f", "#c9ddb0"]
const flowerColors = ["#edc7cf", "#d8c5e8", "#f1c6af", "#e9d7aa", "#bccfe7"]

/** Vines along both edges of the page that grow, leaf and flower as you scroll deeper. */
export function GardenEdges() {
  const left = useRef<SVGSVGElement>(null)
  const right = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const ns = "http://www.w3.org/2000/svg"
    let frame = 0
    const build = (svg: SVGSVGElement, seed: number) => {
      svg.innerHTML = ""
      const h = innerHeight, w = 70
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`)
      let d = `M ${w * .35} -10`, y = -10
      let s = seed
      const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
      while (y < h + 20) {
        const ny = y + 90 + rand() * 60
        d += ` C ${w * (.1 + rand() * .7)} ${y + 30}, ${w * (.1 + rand() * .7)} ${ny - 30}, ${w * (.25 + rand() * .3)} ${ny}`
        y = ny
      }
      const path = document.createElementNS(ns, "path")
      path.setAttribute("d", d); path.setAttribute("class", "vine"); path.setAttribute("pathLength", "1")
      svg.appendChild(path)
      const length = path.getTotalLength()
      const buds: SVGGElement[] = []
      for (let t = .06; t < .98; t += .045 + rand() * .04) {
        const p = path.getPointAtLength(length * t), q = path.getPointAtLength(Math.min(length, length * t + 2))
        const angle = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI
        const g = document.createElementNS(ns, "g")
        g.setAttribute("transform", `translate(${p.x} ${p.y})`)
        const inner = document.createElementNS(ns, "g"); inner.setAttribute("class", "bud")
        inner.dataset.t = String(t)
        if (rand() < .22) {
          for (let k = 0; k < 5; k++) {
            const petal = document.createElementNS(ns, "ellipse")
            petal.setAttribute("rx", "4.2"); petal.setAttribute("ry", "7"); petal.setAttribute("cy", "-6")
            petal.setAttribute("transform", `rotate(${k * 72})`)
            petal.setAttribute("fill", flowerColors[Math.floor(rand() * flowerColors.length)])
            inner.appendChild(petal)
          }
          const centre = document.createElementNS(ns, "circle"); centre.setAttribute("r", "3"); centre.setAttribute("fill", "#e3b85c")
          inner.appendChild(centre)
        } else {
          const leaf = document.createElementNS(ns, "path"), side = rand() < .5 ? 1 : -1
          leaf.setAttribute("d", "M0 0 C 6 -6, 18 -6, 22 0 C 18 6, 6 6, 0 0 Z")
          leaf.setAttribute("transform", `rotate(${angle + side * (50 + rand() * 30)}) scale(${.7 + rand() * .5})`)
          leaf.setAttribute("fill", leafColors[Math.floor(rand() * leafColors.length)])
          inner.appendChild(leaf)
        }
        g.appendChild(inner); svg.appendChild(g); buds.push(inner)
      }
      return { path, buds }
    }
    let parts: { path: SVGPathElement, buds: SVGGElement[] }[] = []
    const rebuild = () => { parts = [left.current && build(left.current, 7), right.current && build(right.current, 31)].filter(Boolean) as typeof parts; update() }
    const update = () => {
      frame = 0
      const max = Math.max(1, document.documentElement.scrollHeight - innerHeight)
      const progress = Math.min(1, Math.max(0, (scrollY - innerHeight * .35) / (max - innerHeight * .35)))
      for (const { path, buds } of parts) {
        path.style.strokeDashoffset = String(1 - progress)
        for (const bud of buds) bud.classList.toggle("open", Number(bud.dataset.t) < progress)
      }
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update) }
    rebuild()
    addEventListener("scroll", onScroll, { passive: true })
    addEventListener("resize", rebuild)
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", rebuild); cancelAnimationFrame(frame) }
  }, [])
  return <div className="garden-edges" aria-hidden="true"><svg ref={left} className="garden-left" /><svg ref={right} className="garden-right" /></div>
}
