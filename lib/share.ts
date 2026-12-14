async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return
  } catch {
    const input = document.createElement("textarea")
    input.value = value
    input.setAttribute("readonly", "")
    input.style.position = "fixed"
    input.style.left = "-9999px"
    document.body.appendChild(input)
    input.select()
    const copied = document.execCommand("copy")
    document.body.removeChild(input)
    if (!copied) throw new Error("Could not copy the link")
  }
}

export async function sharePage(input: { title: string; text?: string; url: string }) {
  const url = input.url.startsWith("http") ? input.url : `${window.location.origin}${input.url}`
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title: input.title, text: input.text || input.title, url })
      return "shared" as const
    }
    await copyText(url)
    return "copied" as const
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return "cancelled" as const
    throw error
  }
}
