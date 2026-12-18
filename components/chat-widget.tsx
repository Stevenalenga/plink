import Script from "next/script"

const CHATWOOT_BASE_URL = "https://chatbot.nyagudatechologies.com"
const CHATWOOT_WEBSITE_TOKEN = "qJATCDfjAPBBKr6bkUFJL4eT"

export function ChatWidget() {
  return (
    <Script id="chatwoot-sdk" strategy="afterInteractive">
      {`(function(d,t) {
        var BASE_URL=${JSON.stringify(CHATWOOT_BASE_URL)};
        var g=d.createElement(t),s=d.getElementsByTagName(t)[0];
        g.src=BASE_URL+"/packs/js/sdk.js";
        g.async = true;
        s.parentNode.insertBefore(g,s);
        g.onload=function(){
          window.chatwootSDK.run({
            websiteToken: ${JSON.stringify(CHATWOOT_WEBSITE_TOKEN)},
            baseUrl: BASE_URL
          })
        }
      })(document,"script");`}
    </Script>
  )
}
