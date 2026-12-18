const companyUrl = "https://www.nyagudatechologies.com/"
const contactUrl = "https://www.nyagudatechologies.com/contact"
const supportEmail = "stevenkmola@gmail.com"
const supportPhone = "+254701497927"
const supportPhoneDisplay = "+254 701 497 927"
const whatsAppUrl = "https://wa.me/254701497927"

const linkClass = "underline underline-offset-4 hover:text-foreground"

export function SiteFooter() {
  return (
    <footer className="shrink-0 break-words border-t bg-background px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 text-center text-xs leading-5 text-muted-foreground">
      <p>
        MapSocial is a product built by{" "}
        <a className={linkClass} href={companyUrl} target="_blank" rel="noopener noreferrer">
          Nyaguda Technologies Limited
        </a>
        .
      </p>
      <p>
        Support:{" "}
        <a className={linkClass} href={`mailto:${supportEmail}`}>
          {supportEmail}
        </a>
        {" · "}
        <a className={linkClass} href={`tel:${supportPhone}`}>
          {supportPhoneDisplay}
        </a>
        {" · "}
        <a className={linkClass} href={whatsAppUrl} target="_blank" rel="noopener noreferrer">
          WhatsApp
        </a>
        {" · "}
        <a className={linkClass} href={contactUrl} target="_blank" rel="noopener noreferrer">
          Contact
        </a>
      </p>
    </footer>
  )
}
