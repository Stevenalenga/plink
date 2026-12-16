import Link from "next/link"
import { LegalPage, LegalSection } from "@/components/legal-page"

export const metadata = {
  title: "Privacy Policy - MapSocial",
  description: "How MapSocial collects, uses, and stores personal information.",
}

export default function PrivacyPolicyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <LegalSection title="Who we are">
        <p>
          MapSocial is a location-sharing and Sellzone service. This policy explains what we collect, why we use it, and the choices you have. Questions and deletion requests go to{" "}
          <a href="mailto:steven.alenga@gmail.com" className="underline underline-offset-4 hover:text-foreground">
            steven.alenga@gmail.com
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Information you give us">
        <p>When you create an account we store your name, email address, and profile photo if you add one. A password account stores the password in hashed form. We do not keep the password itself.</p>
        <p>If you sign in with Google or Microsoft, we receive the name, email address, and photo those services share with us, and we use them to create or open your MapSocial account.</p>
        <p>Places you save include a name and coordinates, plus the visibility you choose: public, followers only, private, or shared with specific people. Some places also have an expiry time.</p>
        <p>
          Sellzone ads can include a title, description, price, currency, images, contact links, and the place of the ad. Bids, buy requests, exchange requests, meeting places, and messages on an ad are stored so the seller and the other person can continue the conversation.
        </p>
      </LegalSection>

      <LegalSection title="How we use it">
        <p>We use this information to:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Create and keep your account signed in</li>
          <li>Show your places and ads only to the people you allow</li>
          <li>Let people follow you and see the places and ads you share with followers</li>
          <li>Send a notice in the app, and an email when email delivery is turned on, about a new bid, an accepted bid, or an ad that is about to expire</li>
          <li>Show the map and your pins</li>
          <li>Take a Paystack payment when you choose to extend an ad</li>
          <li>Respond to a request to correct or delete your account</li>
        </ul>
      </LegalSection>

      <LegalSection title="Who else receives it">
        <p>We use other services to run MapSocial. They receive only what they need for that job:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Supabase stores accounts and the database</li>
          <li>Google or Microsoft confirms your identity when you choose that sign-in</li>
          <li>Google Maps displays the map</li>
          <li>Paystack processes an ad-extension payment. We do not store your card number</li>
          <li>An email provider sends bid and expiry emails when that feature is turned on</li>
        </ul>
        <p>We do not sell your personal information.</p>
      </LegalSection>

      <LegalSection title="Who can see your places and ads">
        <p>A public place or ad can be seen by anyone using MapSocial. A followers-only place or ad is limited to people who follow you, or to the specific followers you pick. A private place stays with you unless you share it with a named person. A bookmark collection is visible only to you, and saving a place does not change who else can see it. A block or mute is stored only for the person who set it, and a report is visible to administrators. A comment or a review is visible to anyone who can see that place or ad. View counts, save counts, and message counts do not name the person. A boost only changes ordering until it ends. Bids and arrangement messages stay between the people involved. A direct message is stored and visible only to the two people in the conversation. If you do not follow each other, that message waits until the other person accepts it. A bidder and a seller can message without that step. Opening a conversation marks those messages delivered and read, unless you turn receipts off on your profile. Photos, GIFs, files, and contacts you send in a chat are stored with that conversation.</p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>We keep your account and the places and ads you have not deleted for as long as the account is open. A place or ad with an expiry time is removed from the map when that time ends. Bids and messages on an expired ad are kept so the record of that arrangement is not lost.</p>
        <p>You can sign out from your profile. Signing out ends the session on that browser. It does not delete your account. To ask for deletion of your account and the data stored with it, email steven.alenga@gmail.com. An administrator then deletes the account.</p>
      </LegalSection>

      <LegalSection title="Cookies and local storage" id="cookies">
        <p>
          MapSocial keeps your sign-in session in the browser’s local storage so you stay signed in. The map and sign-in providers may set their own cookies when you use Google Maps, Google sign-in, or Microsoft sign-in. We do not use advertising cookies.
        </p>
        <p>You can clear site data in your browser. Clearing it signs you out of MapSocial on that browser.</p>
      </LegalSection>

      <LegalSection title="Children">
        <p>MapSocial is not directed at children. Do not create an account if you are under the age required to consent to these terms where you live.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>We may update this policy. The date at the top of this page will change when we do. The current version is always available at this address.</p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Privacy questions:{" "}
          <a href="mailto:steven.alenga@gmail.com" className="underline underline-offset-4 hover:text-foreground">
            steven.alenga@gmail.com
          </a>
          . The terms that govern use of the service are in the{" "}
          <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
            Terms of Service
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  )
}
