"use client"

import { useTheme } from "../contexts/ThemeContext"
import { Sun, Moon } from "lucide-react"

export const ThemeToggle: React.FC = () => {
  const { theme, toggleTheme } = useTheme()

  return (
    <button
      onClick={toggleTheme}
      className="theme-toggle"
      aria-label={`Switch to ${theme === "light" ? "night" : "day"} mode`}
      title={theme === "light" ? "Let the fireflies out" : "Back to daylight"}
    >
      {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  )
}
