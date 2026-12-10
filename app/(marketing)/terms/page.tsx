import Link from "next/link"
import { LegalPage, LegalSection } from "@/components/legal-page"

export const metadata = {
  title: "Terms of Service - MapSocial",
  description: "The terms that apply when you use MapSocial.",
}

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <LegalSection title="Agreement">
        <p>
          These terms apply to MapSocial, the location-sharing and Sellzone service. By creating an account, signing in, or continuing to use MapSocial, you agree to these terms and to the{" "}
          <Link href="/privacy-policy" className="underline underline-offset-4 hover:text-foreground">
            Privacy Policy
          </Link>
          .
        </p>
        <p>If you do not agree, do not create an account and do not use the service.</p>
      </LegalSection>

      <LegalSection title="The service">
        <p>
          MapSocial lets you save places, choose who can see them, follow other people, and publish Sellzone ads. Maps are shown with Google Maps. Accounts can be created with an email and password, or with Google or Microsoft.
        </p>
        <p>We may change, pause, or remove parts of the service. We will keep these terms available at this page.</p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You must give a name and a real email address that you can access. You are responsible for the password you choose and for activity under your account. Sign out on any device you share with someone else.
        </p>
        <p>
          If you sign in with Google or Microsoft, that provider confirms your identity. You can stop that connection from your Google or Microsoft account settings. Doing so may prevent you from signing in that way.
        </p>
        <p>You may sign out at any time from your profile. To close your account and ask us to delete it, email steven.alenga@gmail.com.</p>
      </LegalSection>

      <LegalSection title="Places you save">
        <p>
          You choose whether a place is public, visible to followers, private, or shared with specific people. Public places can expire and be removed on the schedule you set. Followers-only and private places stay limited to the people you allow.
        </p>
        <p>
          Do not save a place in order to track, harass, or reveal someone who has not agreed to be found. You are responsible for the names and details you attach to a place.
        </p>
      </LegalSection>

      <LegalSection title="Sellzone">
        <p>
          A Sellzone ad is your offer to sell, receive bids, arrange a purchase, or arrange an exchange. You may add a description, a price, up to five images, and contact links. Ads are public or visible to followers, stay live for a limited time, and can be recreated when they end.
        </p>
        <p>
          Bids, buy requests, exchange requests, and messages are between you and the other person. Accepting a response does not make MapSocial a party to the sale, the meetup, or the exchange. Arrange payment and handover yourselves. Do not list anything illegal, stolen, or unsafe.
        </p>
      </LegalSection>

      <LegalSection title="Payments">
        <p>
          Extending an ad beyond the free period, when that option is offered, is paid through Paystack. The price and currency are shown before you pay. A payment extends the ad only after Paystack confirms it. MapSocial does not store your card number.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>You agree not to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Break the law or help someone else break it</li>
          <li>Post another person’s private information without permission</li>
          <li>Impersonate someone or use an account that is not yours</li>
          <li>Interfere with the service, other accounts, or the map</li>
          <li>Scrape, copy, or resell the service in bulk</li>
        </ul>
        <p>We may remove content or suspend an account that breaks these terms.</p>
      </LegalSection>

      <LegalSection title="Your content">
        <p>
          You keep ownership of the places, ads, images, and messages you add. You give MapSocial permission to store and display that content so the service can work, including showing a public or followers-only place or ad to the people allowed to see it.
        </p>
      </LegalSection>

      <LegalSection title="Disclaimers">
        <p>
          MapSocial is provided as it is. Map locations, directions, and ad details can be wrong. We do not guarantee that a place, a person, or an item is safe, available, or as described. You are responsible for your own meetings and transactions.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update these terms. The date at the top of this page will change when we do. Continuing to use MapSocial after an update means you accept the updated terms.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions about these terms:{" "}
          <a href="mailto:steven.alenga@gmail.com" className="underline underline-offset-4 hover:text-foreground">
            steven.alenga@gmail.com
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  )
}
