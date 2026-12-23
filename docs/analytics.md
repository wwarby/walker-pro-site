# Usage analytics events

Sent to William's central usage analytics (`https://i.wwarby.com/s.js`, source `walker-pro-site`, allow-listed for
`https://walker-pro.wwarby.com`) from production builds of the live site only. No cookies, nothing stored on the device
unless the visitor opts out (help page, `#privacy`). Nothing on localhost, from automation, or with Global Privacy
Control on. Properties are short enums or counts; the Worker adds country, browser, OS and device class itself.

| Event | When it fires | Properties |
| --- | --- | --- |
| `page_view` | Every page load | path, title, width class `w`, referrer host, UTM (automatic) |
| `page_leave` | Leaving or hiding a page | visible ms, scroll depth bucket (automatic) |
| `store_click` | The Connect IQ Store links: home page pricing button, help page install step | `store` (`garmin`), `placement` (`pricing`, `help`) |
| `outbound_click` | Any other external link (Walker, wwarby.com, Unsplash...) | `host` |
| `form_submit` | The help page's contact form is submitted (before it is checked or sent) | `form` (`contact`), `outcome` (`submitted`) |
| `not_found` | The 404 page (`<meta name="analytics-page">` in `_layouts/base.html`) | path |
| `setup_code` | A setup code is copied, shared or sent on the setup page, or opened or copied on the code page; once per action per code per page visit (`assets/js/usage.js`) | `action` (`copy`, `link`, `share`, `send`, `open`, `phone-copy`), `watch` (device id, or empty) |

The setup's fields and layout go only to the site's own D1 table (README, Usage analytics), never here. There are no
App Store or Play links, so no campaign tags; the Connect IQ Store takes none.
