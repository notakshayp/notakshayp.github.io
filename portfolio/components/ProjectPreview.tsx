// Small looping previews that show each side project doing its thing.
const sprite = [
  "..b....b..",
  ".bbb..bbb.",
  "bbpbbbbbpb",
  "bbbbbbbbbb",
  ".bbbddbbb.",
  "..bbddbb..",
  ".bbbddbbb.",
  "bbpb..bpbb",
  ".bb....bb.",
]
const colors: Record<string, string> = { b: "#7fb3e0", p: "#f2a6b8", d: "#2f5f4a" }

export function ProjectPreview({ name }: { name: string }) {
  if (name === "anu") return (
    <div className="project-preview anu-preview" aria-hidden="true">
      <span className="call-dot" /><small>live call · 00:12</small>
      <div className="wave">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ animationDelay: `${-((i * 37) % 11) / 10}s` }} />)}</div>
    </div>
  )
  if (name === "rezfolio") return (
    <div className="project-preview rez-preview" aria-hidden="true">
      <div className="rez-doc">{[90, 60, 75, 45, 80, 55].map((w, i) => <i key={i} style={{ width: `${w}%`, animationDelay: `${i * .08}s` }} />)}</div>
      <div className="rez-site">{[0, 1, 2, 3].map(i => <i key={i} style={{ animationDelay: `${i * .12}s` }} />)}</div>
    </div>
  )
  if (name === "pxl-artisan") {
    const pixels: { x: number, y: number, c: string }[] = []
    sprite.forEach((row, y) => [...row].forEach((ch, x) => { if (colors[ch]) pixels.push({ x, y, c: colors[ch] }) }))
    return (
      <div className="project-preview pxl-preview" aria-hidden="true">
        <div className="pxl-grid">{pixels.map((p, i) => <i key={i} style={{ gridColumn: p.x + 1, gridRow: p.y + 1, background: p.c, animationDelay: `${i * .045}s` }} />)}</div>
      </div>
    )
  }
  return null
}
