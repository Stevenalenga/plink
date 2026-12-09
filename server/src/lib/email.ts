export async function sendEmail(to: string, subject: string, text: string) {
  const apiKey = process.env.EMAIL_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  if (!apiKey || !from || !to) return false

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, text }),
  })
  if (!response.ok) {
    console.error('Email was not sent:', response.status)
    return false
  }
  return true
}
