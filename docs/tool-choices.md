# Tool choices

[Run the app](../README.md#run-on-android) · [API constraints](implementation-constraints.md)

| Tool | Role and trade-off |
| --- | --- |
| Android, React Native 0.88.2 and React 19.3.0 | Native inputs, navigation, camera and file sharing from one TypeScript app. Android is the build target. A browser-only client would miss the device lifecycle and permission checks. |
| Expo SDK 58 and Expo Dev Client | Config plugins keep native settings reproducible. Local builds require the Android toolchain, but avoid dependence on hosted builds. Expo Go cannot verify the final native configuration. |
| Strict TypeScript and Zod | Types check app code. Runtime validation checks untrusted values, including persisted drafts. Missing response details can still prevent use of an operation. |
| Expo Router, Screens and Safe Area Context | Protected stacks separate sign-in from account routes. Local sheets keep account numbers and identity fields out of navigation parameters. Linking, Constants and React DOM support the router dependency graph. |
| TanStack Query, NetInfo and AppState | Query ownership stays with server reads. A separate global store would duplicate them. Network signals control refresh, but every request still handles failure. |
| React Hook Form | Signup and recovery share field handling. Short editors use component state. |
| Expo Fetch | Bounded HTTPS requests with redirect rejection, cancellation and multipart support. Writes stay outside a retrying client. |
| SecureStore and jwt-decode | Android-backed storage for small records. Decoded expiry limits restoration. Only the service can authenticate a token. Large histories stay out of storage. |
| Camera, Image Picker, Image Manipulator and Screen Capture | On-demand capture, document selection, JPEG re-encoding and sensitive-screen protection. Camera permissions and cleanup require device tests. |
| File System, Print, Sharing and Clipboard | Temporary exports, system share sheet and explicit account-number copying. Recipients control copies after sharing. |
| Papa Parse | Handles quoted CSV and newlines. PDF uses paginated API records and checks the count against the filtered export. |
| Inter via Expo Google Fonts, Expo Font, Lucide, React Native SVG and Linear Gradient | Local font weights, interface icons and data-driven charts. Status Bar, System UI and Splash Screen coordinate native surfaces. Inter uses the SIL Open Font License. See the [Inter project](https://github.com/rsms/inter) and [Lucide licence](https://lucide.dev/license). |
| PaySplit sandbox | Owns registration, eligibility, account balances and settlement. The app contains no payment processor or local ledger. |
| Node, npm, Gradle, OpenJDK and Android SDK | A lockfile pins JavaScript dependencies. The generated Android wrapper builds the native application locally. |
| Jest, jest-expo and React Native Testing Library | Network doubles exercise errors and account changes without live writes. They cannot prove provider compatibility. |
| ESLint, Prettier, Git and GitHub Actions | Consistent checks on pull requests. CI does not sign or publish builds. |

## Development assistance

OpenAI Codex assisted with implementation, tests, documentation and review. Figma and its MCP integration provided design references. GitHub CLI supported issue and pull request management. None of these tools or accounts is required to run the app from source.
