# iLiam calls

## Start a call

1. Sign in to Community with an iLiam profile. Choose **Call someone**, select one to three people, then choose **Audio call** or **Video call**.
2. While connected, either person can choose **+ Add people**, search for an iLiam account and select **Invite**. Inviting someone leaves the current call running. The guest joins the call only. They can hear active microphones and see any active video or screen share.
3. Choose **Done** to return to the call. A room has four places including the host and all invitations, even if someone declines. Start a new call to change the roster once it fills up.

## Receive calls while iLiam is closed

In **Community → Call someone**, select **Enable call notifications** and allow notifications on each device. On iPhone or iPad, first use **Share → Add to Home Screen** in Safari, then launch iLiam from that icon and sign in. Open a call notification to view the invitation and choose whether to answer. A notification never turns on the microphone or camera. Choose **Turn off call notifications** to remove this device.

The call service checks the Firebase sign-in and a fresh Firestore invitation before sending a short-lived Web Push alert. It stores up to five subscriptions per account with a 30-day expiry renewed when you return to Community. The signing key stays in the Cloudflare Worker. Keep the call tab open during a conversation. Closing it stops media. Browser background settings, Do Not Disturb and OS notification permissions can affect ringing. Some browsers need a click before playing the ringtone.

## Deployment and testing

- Changes to [firestore.rules](./firestore.rules) on main automatically deploy through GitHub Actions. Check the live rules verification job before releasing dependent UI changes. GitHub Pages serves the website separately.
- Test with separate browsers and signed-in profiles. Have the recipient invite a third user during a one-on-one call. Check decline, blocking, Do Not Disturb, mute, camera, host hang-up and the four-person limit. Repeat with the receiving site closed and notifications enabled.
- WebRTC sends media between peers. Firestore stores invitations, room membership and signaling records. The current mesh uses STUN. Networks that restrict peer connections may need a TURN relay with short-lived credentials. Never publish permanent TURN credentials.
- The host can end the room for everyone. Call-room and signaling records can remain in Firestore after a call.
- Picture in Picture lets supported browsers float a video above other windows.

## Screen sharing (desktop video calls)

During an **iLiam video call**, choose **🖥 Share screen**, then select a desktop screen, browser tab or application window in your browser's permission chooser. The outgoing camera video is temporarily replaced by the chosen screen for the other participant(s). Choose **⏹ Stop sharing** or use the browser's native **Stop sharing** control to return to your camera. Hanging up also releases screen capture.

- Works in the main 1–4-person WebRTC video-call interface and legacy one-to-one video calls.
- It uses `navigator.mediaDevices.getDisplayMedia()` and WebRTC `RTCRtpSender.replaceTrack()`. The browser prompts every time; no Firebase rules or extra database fields are required.
- **Video calls only** for this version: audio-only calls do not negotiate a video sender. Screen audio and system audio are not shared.
- Desktop browsers with Screen Capture API support (such as current Chromium-based Chrome, Edge or Opera) are the primary targets. Many mobile browsers do not offer web screen sharing.
- If an existing network/browser cannot replace the outgoing video track, the UI shows an error. Screen sharing has not yet been verified in a live multi-device call.
