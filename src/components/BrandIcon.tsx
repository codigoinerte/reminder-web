/**
 * Logo de la app (el del favicon: globo de chat con un reloj). Es un SVG con `currentColor`,
 * así toma el color del texto y funciona en modo claro y oscuro. Misma API que los íconos
 * de lucide (`className="size-5"`).
 */
export function BrandIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
      <path d="M8 10.2 12 13l4.4-3" />
    </svg>
  )
}
