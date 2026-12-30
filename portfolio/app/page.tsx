"use client"

import { Butterflies } from "../components/Butterflies"
import { Blackjack } from "../components/Blackjack"
import { ArrowUpRight, Github, Linkedin, Mail, MapPin } from "lucide-react"
import { ThemeToggle } from "../components/ThemeToggle"

const skillGroups = [
  { category: "Cloud & infrastructure", items: ["AWS", "GCP", "Firebase", "Docker"] },
  { category: "Backend", items: ["Python", "Java", "Node.js", "Flask"] },
  { category: "Frontend", items: ["TypeScript", "React", "Next.js", "Angular", "Tailwind CSS"] },
  { category: "Databases", items: ["PostgreSQL", "DynamoDB", "Redis", "Neo4j"] },
  { category: "Messaging", items: ["Amazon SQS", "Amazon SNS"] },
  { category: "Security", items: ["OAuth 2.0", "JWT", "SAST", "DAST"] },
  { category: "Observability", items: ["CloudWatch", "Grafana", "Prometheus"] },
  { category: "CI/CD & version control", items: ["Git", "GitHub Actions", "Jenkins", "Spinnaker"] },
  { category: "AI & agents", items: ["RAG", "LangChain", "LangGraph", "Google ADK", "LLM & agent evaluation"] },
]

function Work({ brand, years, team, title, copy, stats }: { brand: string; years: string; team: string; title: string; copy: string; stats: string[][] }) {
  return <article className="case">
    <div className="case-side"><img draggable={false} src={`/brands/${brand}.svg`} alt={brand} /><span>{years}</span><small>{team}</small></div>
    <div className="case-main"><h3>{title}</h3><p>{copy}</p><div className="results">{stats.map(s => <span key={s[0]}><b>{s[0]}</b>{s[1]}</span>)}</div></div>
  </article>
}

function Project({ name, icon, url, title, tech }: { name: string; icon: string; url?: string; title: string; tech: string }) {
  const content = <>
    <div className="project-mark"><img src={icon} alt="" /></div>
    <p>{name}</p>
    <h3>{title}</h3>
    <span>{tech}{url && <ArrowUpRight aria-hidden="true" />}</span>
  </>
  return url
    ? <a className="project-card" href={url} target="_blank" rel="noreferrer">{content}</a>
    : <article className="project-card">{content}</article>
}

export default function Home() {
  return <main className="field-guide">
    <Butterflies />
    <Blackjack />
    <header className="rail"><div className="rail-copy"><b>akshay</b></div><nav><a href="#work">work</a><a href="#tools">tools</a><a href="#projects">projects</a><a href="#contact">contact</a><button type="button" className="bj-nav-link" onClick={() => window.dispatchEvent(new Event("open-blackjack"))}>blackjack</button><ThemeToggle /></nav></header>
    <section id="top" className="hero-guide"><h1>I build dependable<br />software for messy<br />real world work.</h1><div className="hero-detail"><p>Systems, AI workflows, and products that make a complicated day feel a little simpler.</p></div></section>
    <section className="manifesto"><p>Clear ownership. Useful automation. Calm systems.</p></section>
    <section id="work" className="work-area">
      <div className="section-title"><h2>A few things<br />I’ve worked on.</h2></div>
      <Work brand="amazon" years="May 2025 — Sept 2026" team="SDE 2 · Amazon Business (MarTech) · HYD" title="Making marketing review faster and more consistent." copy="I led a global service that checks campaign content before it goes live. It combines clear business rules with an AI reviewer, so teams spend less time on repeat checks and more time making good work." stats={[["50%", "less review time"], ["70%", "fewer iterations"], ["90%+", "agreement with reviewers"]]} />
      <Work brand="cisco" years="Jan 2021 — May 2025" team="SDE · Finance IT (Compliance) · BLR" title="Automating SOX work for Finance IT." copy="I led SOXCET, a compliance platform covering 70+ controls. It replaced days of evidence collection with a reliable workflow that brought audit preparation down by more than 60%." stats={[["70+", "controls covered"], ["60%", "less audit prep"], ["minutes", "instead of days"]]} />
    </section>
    <section id="tools" className="tool-area"><div><h2>What I use<br />to get there.</h2><p className="tool-intro">A practical toolkit for building services, shipping changes, and keeping the system understandable afterwards.</p></div><table className="skills-table" aria-label="Tools and technologies by category"><tbody>{skillGroups.map(({ category, items }) => <tr key={category}><th scope="row">{category}</th><td>{items.join(" · ")}</td></tr>)}</tbody></table></section>
    <section id="projects" className="side-projects">
      <div className="section-title"><h2>Things I’ve made<br />for fun and learning.</h2></div>
      <div className="project-cards">
        <Project name="Aranya" icon="/projects/aranya.svg" url="https://aranya.notakshayp.in/" title="Grow a 3D tree from a single seed." tech="Three.js · WebGL · procedural art" />
        <Project name="RAKT" icon="/projects/rakt.svg" url="https://rakt.notakshayp.in/" title="A game engine for players and AI agents." tech="Blood · Metal · open source" />
        <Project name="Veyra" icon="/projects/veyra.svg" url="https://veyra.notakshayp.in/" title="A horror game on a procedurally generated island." tech="Built on RAKT · in development" />
        <Project name="Tripppin" icon="/projects/tripppin.svg" url="https://trippp.in" title="An operating system you talk to." tech="Rust · Alpine Linux · local AI" />
      </div>
    </section>
    <section id="contact" className="contact-guide"><div><h2>Have a tricky<br />problem?</h2><p>Good. Those are my favourite kind.</p></div><div className="contact-list"><a href="mailto:notakshayp@gmail.com"><Mail />notakshayp@gmail.com <ArrowUpRight /></a><a href="https://linkedin.com/in/notakshayp"><Linkedin />linkedin.com/in/notakshayp <ArrowUpRight /></a><a href="https://github.com/notakshayp"><Github />github.com/notakshayp <ArrowUpRight /></a></div></section>
    <footer><span>© 2026 akshay poothamkotil</span><button type="button" className="feeling-lucky" onClick={() => window.dispatchEvent(new Event("open-blackjack"))}>feeling lucky?</button><span><MapPin size={13} /> hyderabad, india</span></footer>
  </main>
}
