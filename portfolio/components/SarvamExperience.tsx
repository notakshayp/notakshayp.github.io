"use client"

import { useEffect } from "react"

export function SarvamExperience() {
  useEffect(() => {
    const work = document.querySelector(".work-area")
    if (!work || work.querySelector(".sarvam-case")) return
    const firstCase = work.querySelector(".case")
    if (!firstCase) return
    firstCase.insertAdjacentHTML("beforebegin", `<article class="case sarvam-case"><div class="case-side"><img draggable="false" src="/brands/sarvam.svg" alt="Sarvam AI"/><span>Sept 2026 — Present</span><small>FDE · BLR</small></div><div class="case-main"><p class="sarvam-now"><i></i>now</p><h3>Something new is brewing.</h3><p>Forward deployed engineering at Sarvam AI. The story lands here soon, so grab some popcorn. 👀 🍿</p></div></article>`)
  }, [])

  return null
}
