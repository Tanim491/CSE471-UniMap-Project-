// Unimap logo from the Figma: purple rounded square with a white "A" peak.
export default function Logo({ size = 36, withText = true, light = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="10" fill={light ? '#fff' : '#6c4cf1'} />
        <path
          d="M11 29 L20 11 L29 29"
          fill="none"
          stroke={light ? '#6c4cf1' : '#fff'}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="24.5" r="2.6" fill={light ? '#6c4cf1' : '#fff'} />
      </svg>
      {withText && (
        <span className={`text-[21px] font-bold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
          Unimap
        </span>
      )}
    </span>
  )
}
