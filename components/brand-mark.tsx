export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <img
      src="/brand/logo.jpg"
      alt="MapSocial"
      className={`rounded-lg object-cover ${className}`}
    />
  )
}
